// N28C — Nexus '28 on your phone. See index.html for how the data flows.
'use strict';
const SUPABASE_URL = 'https://yzbnxpkuhlxsuwzbjifx.supabase.co';
const SUPABASE_KEY = 'sb_publishable_LY-EZORCvEQqW6AeQC5a8w_Z7wmeyjn'; // publishable key: safe in a web page; row-level security protects the data
const sb = supabase.createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: true, autoRefreshToken: true } });
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = { get: (k, d) => { try { return JSON.parse(localStorage.getItem('nx.' + k)) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem('nx.' + k, JSON.stringify(v)); } catch {} } };
const HEX = /^#[0-9a-f]{6}$/i;

const S = {
  user: null, tab: 'chat', status: null, chats: null, study: null, chatData: {}, rows: [], lastSeen: 0,
  agent: store.get('agent', 'flash'), feats: [], openChat: store.get('openChat', null), search: '', chatFilter: 'all',
  review: null, quiz: null, deckView: null, pendingReq: new Map(), photo: null, wmsg: {}, space: null, spaces: null, posts: [], members: [],
  clip: null, sendDraft: { text: '', url: '', photo: null },
  relayRows: [], local: store.get('directRows', []), direct: { url: '', ok: false, at: 0 }
};
const DEFAULT_AGENTS = [{ id: 'flash', name: "Nexus '28 Flash", color: '#ffd36b', handle: 'flash' }, { id: 'lyte', name: "Nexus '28 Lyte", color: '#3dffa0', handle: 'lyte' }, { id: 'neodela', name: "Nexus '28 Neodela", color: '#b18cff', handle: 'neodela' }];
const agents = () => S.status?.agents?.length ? S.status.agents : DEFAULT_AGENTS;
const agentOf = id => agents().find(a => a.id === id) || { id, name: id || 'Nexus', color: '#7aa894', handle: id };
const short = n => String(n || '').replace("Nexus '28 ", '');
// 4.8.1: 5 minutes, not 3 (the computer checks in every 2; one missed check-in on a Wi-Fi blip used to say "offline")
const online = () => S.direct.ok || Date.now() - S.lastSeen < 300e3;
// 3.7: more than one computer. S.devices: every Mac or PC that sent a heartbeat in the last 10 minutes (newest first).
// S.target: 'auto' (whichever computer is on) or one computer's id. Asks carry meta.device so only that one answers;
// if it's been off for 2+ minutes another one picks it up.
S.devices = []; S.target = store.get('target', 'auto');
const devFresh = d => Date.now() - d.seen < 300e3;   // 4.8.1: see online()
const devName = d => d ? (d.name || (d.platform === 'windows' ? 'PC' : 'Mac')) : 'computer';
const devIcon = d => d?.platform === 'windows' ? '🪟' : '🍎';
function chosenDevice() { return S.target === 'auto' ? null : S.devices.find(d => d.id === S.target) || null; }
// what an ask is sent with: the picked computer when it's on, otherwise Auto (and say who answers instead)
function targetMeta() {
  const d = chosenDevice(); if (!d) return {};
  if (devFresh(d)) return { device: d.id };
  const other = S.devices.find(x => x.id !== d.id && devFresh(x));
  if (other && !targetMeta.told) { targetMeta.told = true; toast(`${devName(d)} is off, so ${devName(other)} will answer.`); setTimeout(() => { targetMeta.told = false; }, 60e3); }
  return {};
}
// the computer to talk about in the app ("Your Mac" / "Your PC")
function whichComputer() { const d = chosenDevice() || S.devices.find(devFresh) || S.devices[0]; return d ? (d.platform === 'windows' ? 'PC' : 'Mac') : (/Win/.test(navigator.platform) ? 'PC' : 'computer'); }
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
// 2.9: on an iPhone home-screen app, iOS can report the page as shorter than the screen (by the status-bar height),
// which left an empty strip under the tab bar. Size the page to the real screen there.
function fitStandalone() {
  if (!(navigator.standalone || matchMedia('(display-mode: standalone)').matches) || !isIOS) return;
  const portrait = matchMedia('(orientation: portrait)').matches, full = portrait ? Math.max(screen.width, screen.height) : Math.min(screen.width, screen.height);
  const h = Math.max(innerHeight, full);
  document.documentElement.style.height = document.body.style.height = h + 'px';
}
fitStandalone(); addEventListener('resize', fitStandalone); addEventListener('orientationchange', () => setTimeout(fitStandalone, 300));
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

function toast(t) { const el = $('toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), 2600); }
function ago(ts) { const d = Date.now() - ts; if (d < 60e3) return 'now'; if (d < 3600e3) return Math.round(d / 60e3) + 'm'; if (d < 86400e3) return Math.round(d / 3600e3) + 'h'; return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }); }
function sheet(html, onClick, onClose) { $('sheetBox').innerHTML = html; $('sheet').classList.add('on'); sheet.cb = onClick; sheet.close = onClose; }
function closeSheet() { $('sheet').classList.remove('on'); const c = sheet.close; sheet.cb = null; sheet.close = null; c?.(); }
$('sheet').addEventListener('click', e => { if (e.target === $('sheet')) return closeSheet(); sheet.cb?.(e); });
// A small text-entry sheet. Resolves with the text, or null if cancelled.
function ask(title, { value = '', placeholder = '', ok = 'Save', multiline = false } = {}) {
  return new Promise(res => {
    sheet(`<h3>${esc(title)}</h3>${multiline ? `<textarea class="field" id="askIn" rows="4" placeholder="${esc(placeholder)}">${esc(value)}</textarea>` : `<input class="field" id="askIn" value="${esc(value)}" placeholder="${esc(placeholder)}">`}
      <div class="row2" style="margin-top:12px"><button class="big ghost" data-x="no">Cancel</button><button class="big" data-x="ok">${esc(ok)}</button></div>`, e => {
      const b = e.target.closest('[data-x]'); if (!b) return;
      const v = $('askIn').value.trim(); sheet.close = null; closeSheet(); res(b.dataset.x === 'ok' && v ? v : null);
    }, () => res(null));
    setTimeout(() => $('askIn')?.focus(), 50);
  });
}

// ---------- theme + orb: both follow the desktop app (Settings → Theme / Orb skin on your Mac); not changeable here
function applyTheme(t) {
  if (!t || !HEX.test(t.accent || '') || !HEX.test(t.bg || '')) return;
  const r = document.documentElement.style;
  document.documentElement.dataset.look = t.look === 'classic' ? 'classic' : 'observatory';   // 4.9.0: follows Settings → Shop → Themes → Look on the Mac
  r.setProperty('--accent', t.accent); r.setProperty('--rgb', /^\d{1,3},\d{1,3},\d{1,3}$/.test(t.rgb) ? t.rgb : '61,255,160'); r.setProperty('--bg', t.bg);
  for (const [k, v] of [['--panel', t.panel], ['--panel2', t.panel2], ['--text', t.text], ['--muted', t.muted], ['--on-accent', t.onAccent]]) if (HEX.test(v || '')) r.setProperty(k, v);
  document.querySelector('meta[name="theme-color"]').content = t.bg;
  orbs.forEach(o => o.setSkin(agentOf(S.agent).apex ? 'crucible' : t.skin || 'aurora'));   // color follows the agent you're talking to, like on the Mac
  if (JSON.stringify(t) !== JSON.stringify(store.get('theme', null))) store.set('theme', t);
}
const orbs = [];
function makeOrb(canvas) { const t = store.get('theme', null); const o = window.NexusOrb.create(canvas, { minimal: true, color: store.get('agentColor', t?.accent || '#3dffa0'), skin: t?.skin || 'aurora' }); orbs.push(o); return o; }
const hOrb = makeOrb($('hOrb'));
applyTheme(store.get('theme', null));

// ---------- data
async function loadSync(keys) {
  const { data, error } = await sb.from('companion_sync').select('key,data,updated_at').in('key', keys);
  if (error) { if (/companion_sync/.test(error.message)) S.syncMissing = true; return; }
  for (const r of data) {
    if (r.key === 'status') { S.status = r.data; applyTheme(r.data?.theme); followComputerAgent(r.data, Date.parse(r.updated_at) || 0); }
    else if (r.key === 'chats') S.chats = r.data; else if (r.key === 'study') { S.study = applyQueued(r.data); try { store.set('studyCache', r.data); } catch {} }
    else if (r.key === 'outbox') S.outbox = r.data?.items || [];
    else if (r.key === 'direct') setDirect(r.data);
    else if (r.key.startsWith('chat:')) S.chatData[r.key.slice(5)] = r.data;
  }
}
async function loadRelay() {
  const { data, error } = await sb.from('relay_messages').select('id,direction,kind,agent,content,reply_to,meta,created_at').in('kind', ['ask', 'reply', 'error', 'status']).order('created_at', { ascending: false }).limit(120);
  if (error) return toast(error.message);
  const st = data.find(r => r.kind === 'status');
  { const seen = new Map();
    for (const r of data) if (r.kind === 'status') { const dv = r.meta?.device || { id: 'legacy', name: 'Mac', platform: 'mac' }; if (!seen.has(dv.id)) seen.set(dv.id, { ...dv, seen: new Date(r.created_at).getTime(), version: r.meta?.version || '' }); }
    // 4.4.4: every computer you've used stays on the list (greyed out when it's off): the ones each computer saves for
    // itself (companion_sync 'device:<id>'), plus the ones this phone has seen before
    try { const { data: dv } = await sb.from('companion_sync').select('key,data').like('key', 'device:%'); for (const r of dv || []) { const d = r.data || {}; if (d.id && !seen.has(d.id)) seen.set(d.id, { id: d.id, name: d.name || '', platform: d.platform || 'mac', seen: +d.seen || 0, version: d.version || '' }); } } catch {}
    for (const d of store.get('knownDevices', [])) if (d?.id && !seen.has(d.id) && d.id !== 'legacy') seen.set(d.id, d);
    S.devices = [...seen.values()].sort((a, b) => b.seen - a.seen).slice(0, 8);
    try { store.set('knownDevices', S.devices.filter(d => d.id !== 'legacy')); } catch {} }
  if (st) { S.lastSeen = new Date(st.created_at).getTime(); if (!S.status && st.meta?.agents) S.status = { agents: st.meta.agents, version: st.meta.version }; }
  S.relayRows = data.filter(r => r.kind !== 'error' || !r.meta?.op).reverse(); mergeRows();
  if (S.pendingReq.size) {
    const { data: res } = await sb.from('relay_messages').select('id,kind,content,reply_to').in('reply_to', [...S.pendingReq.keys()]);
    for (const r of res || []) {
      const cb = S.pendingReq.get(r.reply_to); if (!cb) continue;
      S.pendingReq.delete(r.reply_to);
      let v; try { v = JSON.parse(r.content); } catch { v = { ok: false, error: r.content }; }
      cb(v);
      sb.from('relay_messages').delete().in('id', [r.id, r.reply_to]).then(() => {});   // done with it
    }
  }
}
// Ask your Mac to do something (relay kind 'request'). Resolves with its answer, or { ok:false, error:'timeout' }.
const directOk = () => S.direct.ok && (S.target === 'auto' || !S.direct.device || S.direct.device === S.target);
async function request(op, meta = {}, ms = 60000) {
  if (directOk()) {
    try { const r = await directPost('/n28c/request', { op, meta }, ms); setTimeout(refresh, 400); return r; }
    catch (e) { if (e.answered) return { ok: false, error: e.message }; directLost(); }   // couldn't reach the Mac: use the relay
  }
  const { data, error } = await sb.from('relay_messages').insert({ direction: 'to_desktop', kind: 'request', content: op, meta: { op, ...meta, ...targetMeta() } }).select('id').single();
  if (error) { toast(error.message); return { ok: false, error: error.message }; }
  if (!online()) toast(`Your ${whichComputer()} will do this when Nexus is open there.`);
  setTimeout(refresh, 1500);
  return new Promise(res => { S.pendingReq.set(data.id, res); setTimeout(() => { if (S.pendingReq.has(data.id)) { S.pendingReq.delete(data.id); res({ ok: false, error: 'timeout' }); } }, ms); });
}
// ---------- v2.3: straight to your Mac over Tailscale (falls back to the Supabase relay when it can't reach it)
function mergeRows() { S.rows = [...S.relayRows, ...S.local].sort((a, b) => a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0); }
function addLocal(row) { S.local = [...S.local.filter(r => r.id !== row.id), row].slice(-80); store.set('directRows', S.local); mergeRows(); }
function setDirect(d) {
  const url = /^https:\/\/[a-z0-9.-]+\.ts\.net(:\d+)?$/i.test(d?.url || '') ? d.url : '';
  if (url !== S.direct.url) { S.direct = { url, ok: false, at: 0, device: d?.device || '' }; if (url) probeDirect(); else paintHeader(); }
  else S.direct.device = d?.device || '';
}
async function token() { return (await sb.auth.getSession()).data.session?.access_token || ''; }
async function directFetch(path, opts = {}, ms = 5000) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms);
  try {
    let r;
    try { r = await fetch(S.direct.url + path, { ...opts, signal: ctl.signal, headers: { Authorization: 'Bearer ' + await token(), ...(opts.body ? { 'Content-Type': 'application/json' } : {}) } }); }
    catch (e) { throw Object.assign(new Error(e.name === 'AbortError' ? 'timeout' : 'unreachable'), { answered: false }); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(j.error || 'HTTP ' + r.status), { answered: r.status !== 401 && r.status !== 403 ? true : false });
    return j;
  } finally { clearTimeout(t); }
}
const directPost = (path, body, ms) => directFetch(path, { method: 'POST', body: JSON.stringify(body) }, ms);
async function probeDirect() {
  if (!S.direct.url || !S.user) return false;
  const was = S.direct.ok;
  try { const j = await directFetch('/n28c/ping', {}, 4000); S.direct.ok = true; S.lastSeen = Date.now(); if (j.agents?.length && !S.status?.agents?.length) S.status = { ...(S.status || {}), agents: j.agents, version: j.version }; }
  catch { S.direct.ok = false; }
  S.direct.at = Date.now();
  if (was !== S.direct.ok) { paintHeader(); if (S.direct.ok) toast('⚡ Connected straight to your Mac'); }
  return S.direct.ok;
}
function directLost() { if (S.direct.ok) { S.direct.ok = false; paintHeader(); } }
const reqErr = r => r.error === 'timeout' ? "Your Mac didn't answer. Is Nexus open?" : r.error;
let tick = 0, busy = false;
async function refresh() {
  if (!S.user || busy) return;
  if (!navigator.onLine) { paintOffline(); paintHeader(); return render(); }   // offline: what's on the phone still works
  busy = true;
  try {
    await loadRelay();
    const keys = ['status']; if (tick % 10 === 0) keys.push('direct');
    if (S.tab === 'chats' || tick % 3 === 0) keys.push('chats');
    if (S.tab === 'study' || tick % 3 === 0) keys.push('study');
    if (S.tab === 'mac' || tick % 5 === 0) keys.push('outbox');
    if (S.openChat) keys.push('chat:' + S.openChat.id);
    tick++;
    await loadSync(keys);
    if (S.space) { await loadSpace(); updateMyStats(); }
    talkTick();
    paintHeader(); render();
  } finally { busy = false; }
}
// v2.1: Supabase Realtime pushes new replies, syncs and space posts instantly (polling slows down while connected).
function realtime() {
  if (S.rtCh || !sb.channel) return;
  let t = null; const soon = () => { clearTimeout(t); t = setTimeout(refresh, 120); };
  S.rtCh = sb.channel('n28c-' + S.user.id)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'relay_messages', filter: `user_id=eq.${S.user.id}` }, soon)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'companion_sync', filter: `user_id=eq.${S.user.id}` }, soon)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'shared_space_posts' }, p => { if (S.space && p.new?.space_id === S.space.id) soon(); })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'space_session_scores' }, p => { if (S.live && p.new?.session_id === S.live.id) liveLoad(); })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'maintenance_config' }, () => loadNotices())
    .on('postgres_changes', { event: '*', schema: 'public', table: 'announcements' }, () => loadNotices())
    .on('postgres_changes', { event: '*', schema: 'public', table: 'broadcasts' }, () => loadNotices())
    .on('postgres_changes', { event: '*', schema: 'public', table: 'feedback_replies' }, () => loadFeedback(true))
    .subscribe(st => { S.rt = st === 'SUBSCRIBED'; });
}

// Let your Mac know you're looking (so it doesn't buzz your phone for answers you're watching arrive).
async function seen() { if (S.user && !document.hidden) await sb.from('companion_sync').upsert({ key: 'seen', data: { at: Date.now() }, updated_at: new Date().toISOString() }, { onConflict: 'user_id,key' }); }

// ---------- header + tabs
function paintHeader() {
  $('mac').classList.toggle('on', online());
  // 3.9: the Computer tab says Mac or PC for the computer in use (Computer when none is on)
  { const cur = chosenDevice() || S.devices.find(devFresh); const t = $('compTab'); if (t) t.textContent = cur ? (cur.platform === 'windows' ? 'PC' : 'Mac') : S.devices.length ? (S.devices[0].platform === 'windows' ? 'PC' : 'Mac') : 'Computer'; }
  { const d = chosenDevice(), on = S.devices.filter(devFresh), nm = d ? devName(d) : on.length === 1 ? devName(on[0]) : on.length > 1 ? `${on.length} computers` : whichComputer();
    $('mac').classList.toggle('on', d ? devFresh(d) || directOk() : online());
    $('macTxt').textContent = directOk() ? `⚡ ${nm} · direct` : (d ? devFresh(d) : online()) ? `${nm} online` : d && on.length ? `${nm} off · ${devName(on[0])} on` : S.lastSeen ? `${nm} seen ${ago(S.lastSeen)}` : `${nm} offline`;
    $('mac').title = S.devices.length > 1 ? 'Tap to pick which computer answers' : ''; }
  $('sub').textContent = S.tab === 'chat' ? (S.openChat ? S.openChat.title : 'Phone chat') : S.space ? S.space.name : { chats: 'Your chats', study: 'Flashcards', mac: S.devices.length > 1 ? 'Your computers' : 'Your ' + whichComputer(), you: 'You' }[S.tab] || '';
  const due = S.study ? S.study.cards.filter(c => c.due <= Date.now()).length : S.status?.study?.due || 0;
  $('dueBadge').hidden = !due; $('dueBadge').textContent = due;
  const a = agentOf(S.agent); $('agentDot').style.background = a.color; $('agentDot').style.color = a.color; $('agentBtn').title = short(a.name);
  if (HEX.test(a.color || '') && a.color !== paintHeader.color) { paintHeader.color = a.color; orbs.forEach(o => o.setColor(a.color)); store.set('agentColor', a.color); }
  if (!!a.apex !== paintHeader.apex) { paintHeader.apex = !!a.apex; orbs.forEach(o => o.setSkin(a.apex ? 'crucible' : store.get('theme', null)?.skin || 'aurora')); }   // Axiom wears his Crucible skin
  hOrb.setMode(threadItems().pending.length || talk.phase === 'thinking' ? 'thinking' : talk.phase === 'speaking' ? 'speaking' : talk.phase === 'listening' ? 'listening' : 'idle');
}
// 3.7: tap the status pill to pick which computer answers (when you have more than one)
$('mac').onclick = () => {
  if (S.devices.length < 2 && S.target === 'auto') return;
  document.querySelector('.dev-pick')?.remove();
  const m = document.createElement('div'); m.className = 'dev-pick';
  m.innerHTML = `<b>Which computer answers?</b><button data-dev="auto" class="${S.target === 'auto' ? 'on' : ''}">✨ Auto <small>whichever one is on</small></button>` + S.devices.map(d => `<button data-dev="${esc(d.id)}" class="${S.target === d.id ? 'on' : ''}">${devIcon(d)} ${esc(devName(d))} <small>${devFresh(d) ? 'on now' : 'seen ' + ago(d.seen)}${d.version ? ' · ' + esc(d.version) : ''}</small></button>`).join('');
  document.body.appendChild(m);
  setTimeout(() => document.addEventListener('click', function off(e) { if (!m.contains(e.target)) { m.remove(); document.removeEventListener('click', off); } }), 0);
  m.onclick = e => { const b = e.target.closest('[data-dev]'); if (!b) return; S.target = b.dataset.dev; store.set('target', S.target); m.remove(); paintHeader(); toast(S.target === 'auto' ? 'Auto: whichever computer is on answers.' : `${devName(chosenDevice())} answers from now on (another one steps in if it's off).`); };
};
function setTab(t) {
  S.tab = t;
  document.querySelectorAll('nav.tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === t));
  document.querySelectorAll('.view').forEach(v => v.classList.toggle('on', v.id === 'v-' + t));
  $('composer').classList.toggle('on', t === 'chat');
  S.chatSig = null;
  if (t === 'you' && S.user) loadShare();   // 3.12
  paintHeader(); render();
  if (t !== 'chat') $('main').scrollTop = 0;
}
$('tabs').onclick = e => { const b = e.target.closest('[data-t]'); if (b) { if (b.dataset.t === 'study' && S.tab === 'study') { S.space = null; S.deckView = null; S.review = null; S.quiz = null; } setTab(b.dataset.t); } };
// Re-render the open tab (every few seconds). Skipped while you're typing in it, so the keyboard doesn't jump.
function render(force) {
  const ae = document.activeElement, view = $('v-' + S.tab);
  if (!force && ae && view?.contains(ae) && ae.matches('textarea, input:not([type=checkbox]):not([type=radio])') && !(S.tab === 'study' && S.space && ae.id === 'spText')) return;
  ({ chat: renderChat, chats: renderChats, study: renderStudy, mac: renderMac, you: renderYou })[S.tab]?.();
}

// ---------- light, safe markdown (fenced blocks become <pre data-lang> for the interactive widgets)
function md(src) {
  let t = String(src || '');
  const blocks = [];
  t = t.replace(/```([\w-]*)[^\n]*\n?([\s\S]*?)```/g, (m, lang, code) => { blocks.push(`<pre data-lang="${esc(lang)}"><code>${esc(code.replace(/\n$/, ''))}</code></pre>`); return `\u0000${blocks.length - 1}\u0000`; });
  const inline = s => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/(^|\W)\*([^*\s][^*]*)\*/g, '$1<i>$2</i>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>').replace(/(^|\s)(https?:\/\/[^\s<]+)/g, '$1<a href="$2" target="_blank" rel="noopener">$2</a>');
  const out = []; let list = null;
  for (const raw of t.split('\n')) {
    const line = raw.trimEnd();
    const b = line.match(/^\u0000(\d+)\u0000$/);
    const ul = line.match(/^\s*[-*•]\s+(.*)/), ol = line.match(/^\s*\d+[.)]\s+(.*)/), h = line.match(/^#{1,4}\s+(.*)/);
    if ((ul || ol) && !b) { const tag = ul ? 'ul' : 'ol'; if (!list || list.tag !== tag) { if (list) out.push(`</${list.tag}>`); list = { tag }; out.push(`<${tag}>`); } out.push(`<li>${inline((ul || ol)[1])}</li>`); continue; }
    if (list) { out.push(`</${list.tag}>`); list = null; }
    if (b) out.push(blocks[+b[1]]); else if (h) out.push(`<h4>${inline(h[1])}</h4>`); else if (/^\s*\|?[\s:-]+\|[\s:|-]*$/.test(line)) continue;
    else if (line.trim()) out.push(`<p>${inline(line.replace(/^\s*\|(.*)\|\s*$/, (m, r) => r.split('|').map(c => c.trim()).join(' · ')))}</p>`);
  }
  if (list) out.push(`</${list.tag}>`);
  return out.join('').replace(/\u0000(\d+)\u0000/g, (m, i) => blocks[+i]);
}
// Interactive answers (quiz, flashcards, checklist, chart, ideas, risks, logic, insights, palette, hints, next):
// the same widgets as the Mac app. What you do in them is kept here and, for synced chats, saved on your Mac.
const widgetApi = {
  study: { addCards: async (deck, cards) => { const r = await request('add_cards', { deck: deck?.name || 'From a chat', cards }); if (r.ok) toast(`Added ${r.added} card${r.added === 1 ? '' : 's'} to “${r.deck}”`); return r.ok ? { ok: true, deck: { name: r.deck } } : { ok: false, error: reqErr(r) }; } },
  conv: { patchWidget: (convId, ts, key, value) => { if (convId !== 'local') request('patch_widget', { convId, ts, key, value }, 20000); } }
};
function enhance(root, key, m, extra = {}) {
  if (!window.NexusWidgets) return;
  const wm = S.wmsg[key] ||= { ts: m.ts || 1, widget: m.widget || {} };
  window.NexusWidgets.enhance(root, wm, { api: widgetApi, convId: m.convId || 'local', onAsk: extra.onAsk || (t => sendText(t)) });
}

// ---------- chat
function threadItems() {
  const convId = S.openChat?.id || null;
  const askOf = id => S.rows.find(x => x.id === id);
  const relay = S.rows.filter(r => (r.kind === 'ask' || r.kind === 'reply' || r.kind === 'error') && !(r.kind === 'ask' ? r.meta?.spaceId : askOf(r.reply_to)?.meta?.spaceId)
    && ((r.kind === 'ask' ? r.meta?.convId : askOf(r.reply_to)?.meta?.convId) || null) === convId);
  const items = [];
  if (convId) {
    const c = S.chatData[convId];
    for (const m of c?.messages || []) items.push({ key: convId + ':' + m.ts, convId, ...m });
    const since = c ? Math.max(...(c.messages || []).map(m => m.ts || 0), 0) : 0;   // relay rows newer than the synced copy
    for (const r of relay) { const ts = new Date(r.created_at).getTime(); if (ts > since + 2000) items.push(rowItem(r)); }
  } else for (const r of relay) items.push(rowItem(r));
  const pending = S.rows.filter(r => r.kind === 'ask' && !r.meta?.spaceId && (r.meta?.convId || null) === convId && !S.rows.some(x => x.reply_to === r.id));
  return { items, pending };
}
const rowItem = r => r.kind === 'ask' ? { key: r.id, role: 'user', content: r.content, persona: r.agent, features: r.meta?.features || [], photo: !!r.meta?.fileId, ts: new Date(r.created_at).getTime() }
  : { key: r.id, role: 'assistant', persona: r.agent, content: r.content, error: r.kind === 'error', trail: r.meta?.trail || [], ts: new Date(r.created_at).getTime() };
// 3.8: 🔍 what it searched and 📄 what it read, like Test Run (red when that step failed)
// 3.13: a chip for every kind of agent action (search, read, connectors, Spotify, calendar, files, computer actions…), drawn with the Nexus icon set
const CHIP = { search: ['search', 'Searched'], read: ['doc', 'Read'], weather: ['cloud', 'Weather'], calendar: ['calendar', 'Calendar'], reminder: ['alarm', 'Reminder'], look: ['eye', 'Looked at the screen'],
  files: ['folder', 'Files'], device: ['laptop', 'On your computer'], music: ['note', 'Spotify'], chats: ['chat', 'Past chats'], guide: ['question', 'Nexus guide'], connector: ['plug', 'Connector'] };
const chipIc = n => window.NexusIcons?.icon(n) || '';
const trailHtml = t => (t || []).length ? `<div class="trail">${t.map(x => { const [ic, def] = CHIP[x.k] || CHIP.connector, web = x.k === 'search' || x.k === 'read';
  return `<span class="tc ${x.ok === false ? 'fail' : 'ok'} k-${esc(x.k || 'connector')}" title="${esc([x.label, x.t, x.note].filter(Boolean).join(' · '))}">${chipIc(ic)}${web ? def : esc(x.label || def)}${x.t ? ` <b>${esc(x.k === 'search' ? '“' + x.t.slice(0, 50) + '”' : x.t.slice(0, 40))}</b>` : ''}${x.ok === false ? ` <em>${esc(x.note || 'failed')}</em>` : ''}</span>`; }).join('')}</div>` : '';
// 4.9.2: the Observatory redesign (html[data-look="observatory"], the default; Classic HUD keeps the old screens)
const obsLook = () => document.documentElement.dataset.look !== 'classic';
const SV = (() => { const i = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  return { plus: i('<path d="M12 5v14M5 12h14"/>'), mic: i('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>'),
    compose: i('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>'), clear: i('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'), back: i('<path d="M15 18l-6-6 6-6"/>') }; })();
function greeting() {
  const h = new Date().getHours(), part = h < 5 ? 'Up late' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  const name = String(S.me?.nickname || S.me?.display_name || S.user?.user_metadata?.name || '').trim().split(/\s+/)[0];
  return name ? `${part}, ${name}.` : `${part}.`;
}
function renderChat(force) {
  const v = $('v-chat');
  const { items, pending } = threadItems();
  const macBusy = !!(S.openChat && (S.status?.busy || []).includes(S.openChat.id));   // v3.0: the Mac is answering this chat
  const loading = S.openChat && !S.chatData[S.openChat.id];
  const sig = JSON.stringify([S.openChat?.id, macBusy, items.map(m => m.key + (m.content || '').length + '/' + (m.v || 0) + '/' + (m.versions || 0)), pending.length, loading, online(), speech.at, talk.on, S.status?.mission?.round, S.status?.mission?.status, S.status?.mission?.activity]);
  if (!force && sig === S.chatSig) return;
  S.chatSig = sig;
  const ms = S.status?.mission, mlive = ms && !['done', 'error'].includes(ms.status) && S.openChat?.id !== ms.convId;
  const missionCard = mlive ? `<button class="mlive" id="mlive"><b><i></i>⚑ ${esc(ms.title)}</b><small>Round ${ms.round} · ${esc(ms.activity || 'working')} · ${Math.max(0, Math.round((ms.budget - ms.elapsed) / 60000))} min left</small><div class="prog"><span style="width:${Math.round(Math.min(1, ms.elapsed / ms.budget) * 100)}%"></span></div></button>` : '';
  const talkOk = !!(window.SpeechRecognition || window.webkitSpeechRecognition);
  // 4.9.2 Observatory: icon buttons, no "Phone chat" title on the home screen, a greeting instead
  const bar = missionCard + (obsLook() ? `<div class="thread-bar ${S.openChat ? 'open' : 'home'}">${S.openChat ? `<button class="hbtn ic" id="leave" aria-label="Back to Phone chat">${SV.back}</button><b>${esc(S.openChat.title)}</b>` : '<span class="tb-sp"></span>'}
<button class="hbtn ic" id="startBtn" title="Start a huddle, debate, mission…" aria-label="Start a huddle, debate or mission">${SV.plus}</button>${talkOk ? `<button class="hbtn ic ${talk.on ? 'on' : ''}" id="talkBtn" title="Talk mode" aria-label="Talk mode">${SV.mic}</button>` : ''}<button class="hbtn ic" id="newchat" title="New chat" aria-label="New chat">${SV.compose}</button>${S.openChat ? '' : `<button class="hbtn ic" id="clear" title="Clear" aria-label="Clear this chat">${SV.clear}</button>`}</div>`
    : `<div class="thread-bar">${S.openChat ? `<button class="hbtn" id="leave">‹</button><b>${esc(S.openChat.title)}</b>` : '<b>Phone chat</b>'}
<button class="hbtn" id="startBtn" title="Start a huddle, debate, mission…">＋</button>${talkOk ? `<button class="hbtn ${talk.on ? 'on' : ''}" id="talkBtn" title="Talk mode">🎙</button>` : ''}<button class="hbtn" id="newchat">New</button>${S.openChat ? '' : '<button class="hbtn" id="clear">Clear</button>'}</div>`);
  if (!items.length && !pending.length && !loading) {
    const homeTitle = S.openChat ? 'No messages yet' : obsLook() ? greeting() : 'Ask Nexus anything, from anywhere';
    v.innerHTML = bar + `<div class="empty">${!S.openChat && obsLook() ? `<small class="greet-eye">${esc(new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }))}</small>` : ''}<b>${esc(homeTitle)}</b>${online() ? 'Your Mac answers with Nexus right now.' : 'Open Nexus on your Mac and connect N28C (Settings → Phone).'}
      ${S.openChat ? '' : `<div class="suggest">${['What should I study tonight?', 'Quiz me on what I studied this week', 'Give me 3 ideas for a weekend project', 'Explain black holes simply'].map(q => `<button data-sugg="${esc(q)}">${esc(q)}</button>`).join('')}</div>`}</div>`;
  } else {
    v.innerHTML = bar + (loading ? '<div class="center">Loading the chat from your Mac…</div>' : '') + `<div class="msgs">${items.map((m, i) => {
      if (m.role === 'user') return `<div class="msg you" ${m.convId && m.ts && !macBusy ? `data-umenu="${i}"` : ''}>${m.features?.length ? `<div class="feats">${m.features.map(f => `<span>@${esc(f)}</span>`).join('')}</div>` : ''}${m.photo || m.attachments?.some(a => a.kind === 'image' || a.kind === 'screen') ? '<span class="att">📷 Photo</span>\n' : ''}${esc(m.content)}${m.edited ? '<small class="edited">edited</small>' : ''}</div>`;
      const a = agentOf(m.persona);
      return `<div class="msg ai ${m.error ? 'err' : ''}" data-i="${i}"><div class="who"><i style="background:${esc(a.color)}"></i>${esc(short(a.name).toUpperCase())}</div>${trailHtml(m.trail)}<div class="body">${m.error ? esc(m.content) : md(m.content)}</div>
        ${(() => { const lastAi = m.convId && i === items.length - 1 && !pending.length && !macBusy;     // v3.0: Copy · Share · versions · Redo, like the Mac
          return `<div class="tools">${m.error ? '' : `<button data-copy="${i}" title="Copy">⧉ Copy</button>${navigator.share ? `<button data-share="${i}" title="Share">⤴ Share</button>` : ''}<button data-speak="${i}" class="${speech.at === i ? 'on' : ''}">${speech.at === i ? '■ Stop' : '🔊 Read'}</button>`}
            ${lastAi && m.versions > 1 ? `<span class="vers"><button data-ver="${m.v - 1}" ${m.v <= 0 ? 'disabled' : ''} aria-label="Previous version">‹</button>${m.v + 1}/${m.versions}<button data-ver="${m.v + 1}" ${m.v >= m.versions - 1 ? 'disabled' : ''} aria-label="Next version">›</button></span>` : ''}
            ${lastAi ? '<button data-redo="1" title="Answer again">↻ Redo</button>' : ''}</div>`; })()}</div>`;
    }).join('')}${macBusy && !pending.length ? `<div class="wait"><span class="dots"><i></i><i></i><i></i></span>Nexus is typing on your Mac…</div>` : ''}${pending.length ? (() => { const who = short(agentOf(pending.at(-1).agent).name); return `<div class="wait"><span class="dots"><i></i><i></i><i></i></span>${esc(online() ? `${who} is thinking…` : `${who} will answer when your Mac is online`)}</div>`; })() : ''}</div>`;
    v.querySelectorAll('.msg.ai:not(.err)').forEach(el => { const m = items[+el.dataset.i]; enhance(el.querySelector('.body'), m.key, m); });
  }
  S.lastItems = items;
  const nearBottom = $('main').scrollHeight - $('main').scrollTop - $('main').clientHeight < 160;
  if (nearBottom || S.scrollDown) { $('main').scrollTop = $('main').scrollHeight; S.scrollDown = false; }
  renderFeats();
}
// Clicks inside interactive answers belong to the widget (it may have redrawn itself already, detaching the button).
const ownClick = (e, t) => t && e.currentTarget.contains(t) && !t.closest('.widget, .code-bar, .nx-wrap');
$('v-chat').onclick = async e => {
  const um = e.target.closest('[data-umenu]'); if (um && !e.target.closest('button')) return myMessageMenu(S.lastItems[+um.dataset.umenu]);
  const t = e.target.closest('button'); if (!ownClick(e, t)) return;
  if (t.dataset.sugg) return sendText(t.dataset.sugg);
  if (t.dataset.copy) { navigator.clipboard?.writeText(S.lastItems[+t.dataset.copy].content); toast('Copied'); }
  if (t.dataset.share) { navigator.share?.({ text: S.lastItems[+t.dataset.share].content }).catch(() => {}); }
  if (t.dataset.ver !== undefined && S.openChat) { t.disabled = true; const r = await request('set_version', { id: S.openChat.id, index: +t.dataset.ver }); if (!r.ok) toast(reqErr(r)); else { await loadSync(['chat:' + S.openChat.id]); renderChat(true); } }
  if (t.dataset.redo && S.openChat) { t.disabled = true; t.textContent = 'Asking…'; const r = await request('regenerate', { id: S.openChat.id }); if (!r.ok) { toast(reqErr(r)); t.disabled = false; t.textContent = '↻ Redo'; } else toast('Answering again on your Mac…'); }
  if (t.dataset.speak) speak(+t.dataset.speak);
  if (t.id === 'talkBtn') return talk.on ? stopTalk() : startTalk();
  if (t.id === 'startBtn') return startMenu();
  if (t.id === 'mlive') return openChat({ id: S.status.mission.convId, title: 'Mission: ' + S.status.mission.title });
  if (t.id === 'leave') { S.openChat = null; store.set('openChat', null); S.scrollDown = true; paintHeader(); renderChat(true); }
  if (t.id === 'newchat') { S.openChat = null; store.set('openChat', null); await clearPhoneRows(); request('new_chat'); toast('New chat'); renderChat(true); }
  if (t.id === 'clear') { if (!confirm('Clear this phone chat? (Your chats on the Mac stay.)')) return; await clearPhoneRows(); request('new_chat'); toast('Cleared'); renderChat(true); }
};
async function clearPhoneRows() {
  const ids = S.rows.filter(r => ['ask', 'reply', 'error'].includes(r.kind) && !r.meta?.spaceId).map(r => r.id);
  const cloudIds = ids.filter(id => typeof id === 'number' || !String(id).startsWith('d'));
  for (let i = 0; i < cloudIds.length; i += 100) await sb.from('relay_messages').delete().in('id', cloudIds.slice(i, i + 100));
  S.relayRows = S.relayRows.filter(r => !ids.includes(r.id));
  S.local = S.local.filter(r => r.meta?.spaceId); store.set('directRows', S.local); mergeRows();
}
// @features for the current agent: a few quick toggles
function renderFeats() {
  const a = agentOf(S.agent);
  const pref = ['Homework', 'OmniBrief', 'Seek', 'Cognition', 'StudyMode', 'Magyk', 'Synergy', 'ClarityLens', 'Knowledge', 'Cite', 'QuantumThread', 'NexusForge', 'FortressLens', 'SwiftStream'];
  const list = (a.features || []).filter(f => pref.includes(f)).sort((x, y) => pref.indexOf(x) - pref.indexOf(y)).slice(0, 9);
  S.feats = S.feats.filter(f => list.includes(f));
  $('featrow').innerHTML = list.map(f => `<button data-f="${esc(f)}" class="${S.feats.includes(f) ? 'on' : ''}">@${esc(f)}</button>`).join('');
  $('featrow').style.display = list.length && (S.featsOpen || S.feats.length) ? 'flex' : 'none';
  $('featBtn').hidden = !list.length; $('featBtn').classList.toggle('on', !!S.feats.length);
}
$('featBtn').onclick = () => { S.featsOpen = !S.featsOpen; renderFeats(); };
$('featrow').onclick = e => { const b = e.target.closest('[data-f]'); if (!b) return; const f = b.dataset.f; S.feats = S.feats.includes(f) ? S.feats.filter(x => x !== f) : [...S.feats, f]; renderFeats(); };

// Photos: shrunk on the phone, uploaded to your account, picked up (and deleted) by your Mac.
async function shrink(file, max = 1600, q = .82) {
  const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error("Couldn't open that photo.")); i.src = URL.createObjectURL(file); });
  const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  URL.revokeObjectURL(img.src);
  const url = c.toDataURL('image/jpeg', q);
  return { url, b64: url.split(',')[1], name: (file.name || 'photo').replace(/\.\w+$/, '') + '.jpg' };
}
async function upload(photo) {
  const { data, error } = await sb.from('companion_files').insert({ name: photo.name.slice(0, 120), mime: 'image/jpeg', data: photo.b64 }).select('id').single();
  if (error) throw new Error(/companion_files/.test(error.message) ? 'Run the v1.8 Supabase SQL to send photos.' : error.message);
  return data.id;
}
let fileFor = 'chat';
$('attach').onclick = () => { fileFor = 'chat'; $('file').click(); };
$('file').onchange = async () => {
  const f = $('file').files[0]; $('file').value = ''; if (!f) return;
  try {
    const p = await shrink(f);
    if (fileFor === 'send') { S.sendDraft.photo = p; return renderMac(); }
    if (fileFor === 'scan') return scanSheet(p);
    S.photo = p;
    if ((agentOf(S.agent).features || []).includes('Homework') && !S.feats.includes('Homework')) { S.feats.push('Homework'); renderFeats(); toast('Homework helper on: you get hints first'); }
    paintPhoto();
  } catch (e) { toast(e.message); }
};
function paintPhoto() {
  $('photo').hidden = !S.photo;
  $('photo').innerHTML = S.photo ? `<img src="${S.photo.url}" alt=""><span>Photo attached${S.feats.includes('Homework') ? ' · Homework helper' : ''}</span><button id="unphoto">✕</button>` : '';
}
$('photo').onclick = e => { if (e.target.id === 'unphoto') { S.photo = null; paintPhoto(); } };

async function sendText(q, extra = {}) {
  q = String(q || '').trim();
  if (!q && !S.photo) return null;
  const stop = phoneBlocked(); if (stop) { toast(stop); return null; }
  $('send').disabled = true;
  try {
    const base = { features: S.feats, ...(S.openChat ? { convId: S.openChat.id } : {}), ...extra };
    // v2.3: straight to your Mac over Tailscale (the question, photo and answer don't go through the cloud)
    if (directOk() && !base.spaceId) {
      const id = 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), agent = S.agent, photo = S.photo, content = (q || (photo ? 'Help me with this.' : '')).slice(0, 8000);
      addLocal({ id, direction: 'to_desktop', kind: 'ask', agent, content, meta: { ...base, ...(photo ? { photo: true } : {}) }, created_at: new Date().toISOString() });
      S.photo = null; paintPhoto(); S.feats = []; S.featsOpen = false; S.scrollDown = true; render();
      directPost('/n28c/ask', { agent, content, meta: base, file: photo ? { name: photo.name, mime: 'image/jpeg', data: photo.b64 } : null }, 6 * 60e3)
        .then(r => addLocal({ id: id + 'r', direction: 'to_phone', kind: r.ok ? 'reply' : 'error', agent: r.agent || agent, content: String(r.ok ? r.text || '(no reply)' : r.error || 'Something went wrong.'), reply_to: id, meta: { model: r.model || '', convId: base.convId, trail: r.trail || [] }, created_at: new Date().toISOString() }))
        .catch(e => {
          if (e.answered || e.message === 'timeout') return addLocal({ id: id + 'r', direction: 'to_phone', kind: 'error', agent, content: e.message === 'timeout' ? "Your Mac took too long. It may still finish: check Chats." : e.message, reply_to: id, meta: {}, created_at: new Date().toISOString() });
          // never reached the Mac: send it the usual way
          directLost(); S.local = S.local.filter(r => r.id !== id); store.set('directRows', S.local); mergeRows();
          if (photo) S.photo = photo;
          sendText(q, extra);
        })
        .finally(() => { paintHeader(); render(); });
      return id;
    }
    let fileId = null;
    if (S.photo) { toast('Sending photo…'); fileId = await upload(S.photo); }
    const meta = { ...base, ...(fileId ? { fileId } : {}), ...targetMeta() };
    const { data, error } = await sb.from('relay_messages').insert({ direction: 'to_desktop', kind: 'ask', agent: S.agent, content: (q || (fileId ? 'Help me with this.' : '')).slice(0, 8000), meta }).select('id').single();
    if (error) { toast(error.message); return null; }
    S.photo = null; paintPhoto(); S.feats = []; S.featsOpen = false; S.scrollDown = true;
    refresh();
    return data.id;
  } catch (e) { toast(e.message); return null; } finally { $('send').disabled = false; }
}
async function send() { const q = $('q').value; const id = await sendText(q); if (id) { $('q').value = ''; autosize(); } }
$('send').onclick = send;
const autosize = () => { $('q').style.height = 'auto'; $('q').style.height = Math.min(140, $('q').scrollHeight) + 'px'; };
$('q').addEventListener('input', autosize);
$('q').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !/Mobi|iPhone|Android/.test(navigator.userAgent)) { e.preventDefault(); send(); } });
// Agent picker (all agents, including classic models)
// 4.8.2: the agent you use on your computer carries over to N28C while the computer is on (a fresh status). When it's off,
// N28C keeps the last agent it had (the one carried over, or the one you picked here). Picking one here sticks until you
// switch agents on the computer again.
function followComputerAgent(st, at) {
  const cur = st?.current?.agent; if (!cur || Date.now() - at > 300e3) return;
  if (cur === store.get('agentFromComputer', '') && S.agent) return;   // the computer hasn't switched since we last followed it
  if (!agents().some(a => a.id === cur)) return;
  store.set('agentFromComputer', cur);
  if (S.agent !== cur) { S.agent = cur; store.set('agent', cur); try { paintHeader(); renderFeats(); } catch { /* not drawn yet */ } }
}
function pickAgent(onPick) {
  const beta = agents().filter(a => a.apex), core = agents().filter(a => !a.legacy && !a.apex), legacy = agents().filter(a => a.legacy);
  const row = a => `<button class="opt ${a.id === S.agent ? 'on' : ''}" data-a="${esc(a.id)}"><i style="background:${esc(a.color)}"></i><b>${esc(short(a.name))}</b><small>${a.apex ? 'APEX · BETA' : a.agentic ? 'AGENT' : esc(a.tag || '')}</small></button>`;
  sheet(`${beta.length ? `<h3 style="color:#ff8a97">BETA AGENTS</h3>${beta.map(row).join('')}<h3 style="margin-top:14px">AGENTS</h3>` : '<h3>AGENTS</h3>'}${core.map(row).join('')}${legacy.length ? `<h3 style="margin-top:14px">CLASSIC MODELS</h3>${legacy.map(row).join('')}` : ''}`, e => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    S.agent = b.dataset.a; store.set('agent', S.agent); closeSheet(); paintHeader(); renderFeats(); onPick?.();
    if (agentOf(S.agent).apex) toast("⚠ Axiom · APEX BETA · very high AI use, counts toward your weekly minutes");
  });
}
$('agentBtn').onclick = () => pickAgent();
// Dictation (where the browser supports it)
const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
if (Rec) {
  $('mic').hidden = false;
  let rec = null;
  $('mic').onclick = () => {
    if (rec) { rec.stop(); return; }
    rec = new Rec(); rec.lang = navigator.language || 'en-US'; rec.interimResults = true;
    const base = $('q').value ? $('q').value + ' ' : '';
    rec.onresult = e => { $('q').value = base + [...e.results].map(r => r[0].transcript).join(''); autosize(); };
    rec.onend = () => { rec = null; $('mic').classList.remove('live'); };
    rec.onerror = () => { rec = null; $('mic').classList.remove('live'); };
    rec.start(); $('mic').classList.add('live');
  };
}

// ---------- read aloud. Safari drops speech when cancel() and speak() run back to back, and Chrome stops long
// utterances after ~15 s, so text is spoken in sentence-sized chunks, all queued at once.
const speech = { at: -1, keep: null, token: 0 };
function speakable(src) {
  return String(src || '').replace(/```[\s\S]*?```/g, ' ').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/https?:\/\/\S+/g, 'link')
    .replace(/^\s*[-*•]\s+/gm, '').replace(/^#+\s*/gm, '').replace(/[*_`>|#]/g, '').replace(/\s+/g, ' ').trim();
}
function stopSpeech(quiet) { speech.at = -1; speech.token++; clearInterval(speech.keep); try { speechSynthesis.cancel(); } catch {} try { player.pause(); } catch {} if (!quiet) renderChat(true); }
// Which voice reads answers: your Mac's (same as Nexus's spoken replies there: ElevenLabs, OpenAI or a macOS voice) or
// one of this phone's voices. Chosen in You → Voice.
const voicePref = () => store.get('voice', { mode: 'mac', name: '' });
const player = new Audio(); player.preload = 'auto'; player.setAttribute('playsinline', '');
// A tiny silent clip, played inside a tap: iPhones only let a page play sound later if it started some in a tap.
const SILENT = (() => { const n = 800, b = new ArrayBuffer(44 + n * 2), v = new DataView(b), w = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 16000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
  return URL.createObjectURL(new Blob([b], { type: 'audio/wav' })); })();
function unlockAudio() { try { player.src = SILENT; player.play().catch(() => {}); } catch {} try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } catch {} }
function sayText(text, onDone, agent) {
  const pref = voicePref();
  if (pref.mode !== 'mac') return sayPhone(text, onDone, pref.name);
  if (!online()) { toast("Your Mac is offline, so this phone's voice reads it."); return sayPhone(text, onDone, pref.name); }
  const token = ++speech.token;
  hOrb.setMode('thinking');
  (async () => {
    const r = await request('tts', { text: text.slice(0, 3500), agent: agent || S.agent }, 90000);
    if (token !== speech.token) return;
    if (!r.ok) { toast(`Mac voice: ${reqErr(r)} Using this phone's voice.`); return sayPhone(text, onDone, pref.name); }
    const { data } = await sb.from('companion_sync').select('data').eq('key', 'tts').single();
    if (token !== speech.token) return;
    const a = data?.data;
    if (!a || a.id !== r.id) { toast("Couldn't get the audio. Using this phone's voice."); return sayPhone(text, onDone, pref.name); }
    const bytes = Uint8Array.from(atob(a.b64), c => c.charCodeAt(0));
    if (player.src.startsWith('blob:') && player.src !== SILENT) URL.revokeObjectURL(player.src);
    player.src = URL.createObjectURL(new Blob([bytes], { type: a.mime }));
    player.onended = () => { if (token === speech.token) onDone?.(); };
    player.onplay = () => hOrb.setMode('speaking');
    player.play().catch(() => { toast('Tap Read aloud again to play.'); onDone?.(); });
  })();
  return true;
}
function sayPhone(text, onDone, voiceName) {
  if (!('speechSynthesis' in window)) { toast("This browser can't read aloud."); return false; }
  const synth = window.speechSynthesis;
  if (synth.speaking || synth.pending) synth.cancel();
  const chunks = text.match(/[^.!?]+[.!?]*\s*/g)?.reduce((a, s) => { if (a.length && (a.at(-1) + s).length < 220) a[a.length - 1] += s; else a.push(s); return a; }, []) || [text];
  const voices = synth.getVoices(), lang = (navigator.language || 'en-US').slice(0, 2);
  const voice = (voiceName && voices.find(v => v.name === voiceName)) || voices.find(v => v.lang?.startsWith(lang) && /enhanced|premium|natural|siri|samantha|google/i.test(v.name)) || voices.find(v => v.lang?.startsWith(lang)) || null;
  chunks.forEach((c, n) => {
    const u = new SpeechSynthesisUtterance(c.trim());
    if (voice) u.voice = voice;
    u.lang = voice?.lang || navigator.language || 'en-US'; u.rate = 1.02;
    u.onstart = () => hOrb.pulse(.4);
    u.onboundary = () => hOrb.setLevel(.6);
    if (n === chunks.length - 1) u.onend = () => onDone?.();
    u.onerror = e => { if (e.error !== 'interrupted' && e.error !== 'canceled') { toast(isIOS ? 'Read aloud stopped. Check the silent switch.' : 'Read aloud stopped.'); onDone?.(); } };
    synth.speak(u);
  });
  synth.resume();
  clearInterval(speech.keep); speech.keep = setInterval(() => { if (!synth.speaking) return; synth.pause(); synth.resume(); }, 10000);
  return true;
}
function speak(i) {
  if (speech.at === i) return stopSpeech();
  const text = speakable(S.lastItems[i]?.content);
  if (!text) return;
  unlockAudio();
  speech.at = i;
  if (!sayText(text, () => { if (speech.at === i) stopSpeech(); }, S.lastItems[i]?.persona)) speech.at = -1;
  renderChat(true);
}
if ('speechSynthesis' in window) { speechSynthesis.getVoices(); speechSynthesis.onvoiceschanged = () => speechSynthesis.getVoices(); }

// ---------- Talk mode: you talk → it's sent → the answer is read aloud → it listens again. Say "stop" or "bye" to end.
const talk = { on: false, phase: 'off', askId: null, heard: '', rec: null };
function paintTalk() {
  $('talkbar').hidden = !talk.on; $('typebar').hidden = talk.on;
  if (!talk.on) return;
  const a = short(agentOf(S.agent).name);
  const label = { listening: 'Listening…', thinking: `${a} is thinking…`, speaking: `${a} is talking`, idle: 'Tap the orb to talk' }[talk.phase] || '';
  if (!$('tOrb')) { $('talkbar').innerHTML = `<div class="talk"><canvas id="tOrb" width="112" height="112"></canvas><div><b id="tLabel"></b><small id="tHeard"></small></div><button class="hbtn" id="tEnd">End</button></div>`; talk.orb = makeOrb($('tOrb')); }
  $('tLabel').textContent = label; $('tHeard').textContent = talk.heard || (talk.phase === 'listening' ? 'Say "bye" to stop' : '');
  talk.orb.setMode(talk.phase === 'idle' ? 'idle' : talk.phase);
}
$('talkbar').onclick = e => { if (e.target.id === 'tEnd') return stopTalk(); if (e.target.id === 'tOrb' && ['idle', 'speaking'].includes(talk.phase)) { stopSpeech(true); listen(); } };
function startTalk() {
  if (!Rec) return toast("This browser can't listen. Try Safari or Chrome.");
  // Unlock speech inside the tap (iOS only lets a page speak after the user touched it).
  unlockAudio();
  talk.on = true; S.chatSig = null; paintTalk(); renderChat(true); listen();
}
function stopTalk() { talk.on = false; talk.phase = 'off'; talk.askId = null; try { talk.rec?.abort(); } catch {} stopSpeech(true); paintTalk(); renderChat(true); paintHeader(); }
function listen() {
  if (!talk.on) return;
  try { talk.rec?.abort(); } catch {}
  const rec = talk.rec = new Rec(); rec.lang = navigator.language || 'en-US'; rec.interimResults = true; rec.continuous = false;
  talk.heard = ''; talk.phase = 'listening'; paintTalk(); paintHeader();
  rec.onresult = e => { talk.heard = [...e.results].map(r => r[0].transcript).join(''); talk.orb?.setLevel(.7); paintTalk(); };
  rec.onerror = () => {};
  rec.onend = async () => {
    if (!talk.on || talk.rec !== rec) return;
    const said = talk.heard.trim();
    if (!said) { talk.phase = 'idle'; return paintTalk(); }
    if (/^(stop|bye|goodbye|that's all|end)\W*$/i.test(said)) return stopTalk();
    talk.phase = 'thinking'; paintTalk(); paintHeader();
    talk.askId = await sendText(said);
    if (!talk.askId) { talk.phase = 'idle'; paintTalk(); }
  };
  try { rec.start(); } catch { talk.phase = 'idle'; paintTalk(); }   // no tap → the user taps the orb
}
function talkTick() {
  if (!talk.on || talk.phase !== 'thinking' || !talk.askId) return;
  const r = S.rows.find(x => x.reply_to === talk.askId);
  if (!r) return;
  talk.askId = null; talk.phase = 'speaking'; talk.heard = ''; paintTalk();
  const ok = sayText(speakable(r.content), () => { if (talk.on && talk.phase === 'speaking') listen(); }, r.agent);
  if (!ok) { talk.phase = 'idle'; paintTalk(); }
}

// ---------- ＋ Start: huddle, debate, mission, cite, talk (v2.0)
const usableAgents = () => { const u = S.status?.usable; return agents().filter(a => !a.legacy && !a.agentic && (!u || u.includes(a.id))); };
const agentOpts = sel => usableAgents().map(a => `<option value="${esc(a.id)}" ${a.id === sel ? 'selected' : ''}>${esc(short(a.name))}</option>`).join('');
function startMenu() {
  sheet(`<h3>START</h3>
    <button class="opt" data-st="huddle">◍ <b>Huddle</b><small>several agents answer at once</small></button>
    <button class="opt" data-st="debate">⚖ <b>Debate</b><small>two agents argue, one judges</small></button>
    <button class="opt" data-st="mission">⚑ <b>Mission</b><small>Paragon works on a goal</small></button>
    <button class="opt" data-st="cite">❝ <b>Cite a source</b><small>MLA · APA · Chicago</small></button>
    ${Rec ? '<button class="opt" data-st="talk">🎙 <b>Talk mode</b><small>speak, listen, repeat</small></button>' : ''}`, e => {
    const b = e.target.closest('[data-st]'); if (!b) return;
    const k = b.dataset.st; closeSheet();
    if (k === 'huddle') return huddleSheet();
    if (k === 'debate') return debateSheet();
    if (k === 'mission') { setTab('mac'); setTimeout(() => $('mGoal')?.focus(), 100); return; }
    if (k === 'cite') return citeSheet();
    if (k === 'talk') return startTalk();
  });
}
function huddleSheet() {
  const list = usableAgents(); const pick = new Set(list.slice(0, 3).map(a => a.id));
  sheet(`<h3>◍ HUDDLE</h3><label>Ask them</label><textarea class="field" id="hdQ" rows="3" placeholder="What's the best way to learn a language fast?">${esc($('q').value)}</textarea>
    <label>Who's in (2–4)</label><div class="chips" id="hdA" style="flex-wrap:wrap">${list.map(a => `<button data-hd="${esc(a.id)}" class="${pick.has(a.id) ? 'on' : ''}"><i style="background:${esc(a.color)}"></i>${esc(short(a.name))}</button>`).join('')}</div>
    <button class="big" id="hdGo" style="margin-top:12px">◍ Start huddle</button><div class="note">Each agent answers, then one sums up. It shows up as a chat you can watch.</div>`, async e => {
    const c = e.target.closest('[data-hd]');
    if (c) { const id = c.dataset.hd; if (pick.has(id)) pick.delete(id); else if (pick.size < 4) pick.add(id); c.classList.toggle('on', pick.has(id)); return; }
    if (e.target.id !== 'hdGo') return;
    const q = $('hdQ').value.trim(); if (q.length < 2) return toast('Ask them something first.');
    if (pick.size < 2) return toast('Pick at least two agents.');
    closeSheet(); toast('◍ Starting the huddle…');
    const r = await request('huddle', { question: q, agents: [...pick] });
    if (!r.ok) return toast(reqErr(r));
    $('q').value = ''; autosize(); openChat({ id: r.convId, title: r.title });
  });
}
function debateSheet() {
  const list = usableAgents();
  if (list.length < 2) return toast('A debate needs two agents you can use on your Mac.');
  sheet(`<h3>⚖ DEBATE</h3><label>Topic</label><input class="field" id="dbT" placeholder="Homework should be banned" value="${esc($('q').value)}">
    <div class="row2"><div><label>For</label><select class="field" id="dbP">${agentOpts(list[0].id)}</select></div><div><label>Against</label><select class="field" id="dbC">${agentOpts(list[1].id)}</select></div></div>
    <div class="row2"><div><label>Judge</label><select class="field" id="dbJ"><option value="">No judge</option>${agentOpts(list[2]?.id || '')}</select></div><div><label>Rounds</label><select class="field" id="dbR"><option>1</option><option selected>2</option><option>3</option></select></div></div>
    <button class="big" id="dbGo" style="margin-top:12px">⚖ Start debate</button>`, async e => {
    if (e.target.id !== 'dbGo') return;
    const topic = $('dbT').value.trim(), pro = $('dbP').value, con = $('dbC').value;
    if (topic.length < 4) return toast('What should they debate?');
    if (pro === con) return toast('Pick two different agents.');
    closeSheet(); toast('⚖ Starting the debate…');
    const r = await request('debate', { topic, pro, con, judge: $('dbJ').value, rounds: +$('dbR').value });
    if (!r.ok) return toast(reqErr(r));
    $('q').value = ''; autosize(); openChat({ id: r.convId, title: r.title });
  });
}
function citeSheet(url = '') {
  sheet(`<h3>❝ CITE A SOURCE</h3><input class="field" id="ctU" inputmode="url" placeholder="https://… (an article, a page, a video)" value="${esc(url)}">
    <label class="tgl" style="border:0"><span>Save it to my Mac's citations</span><input type="checkbox" id="ctS" checked></label>
    <button class="big" id="ctGo">Make citations</button><div id="ctOut"></div>`, async e => {
    const cp = e.target.closest('[data-ct]'); if (cp) { try { await navigator.clipboard.writeText(cp.dataset.ct); toast('Copied'); } catch { toast("Couldn't copy"); } return; }
    if (e.target.id !== 'ctGo') return;
    let u = $('ctU').value.trim(); if (!u) return toast('Paste a link first.'); if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
    e.target.disabled = true; e.target.textContent = 'Reading the page…';
    const r = await request('cite', { url: u, save: $('ctS').checked });
    e.target.disabled = false; e.target.textContent = 'Make citations';
    if (!r.ok) return toast(reqErr(r));
    $('ctOut').innerHTML = `<div class="note" style="margin:8px 4px">${esc(r.title)}</div>` + [['MLA 9', r.mla], ['APA 7', r.apa], ['Chicago', r.chicago]].map(([l, t]) => `<div class="panel" style="margin:6px 0"><h4>${l}<span><button class="hbtn" data-ct="${esc(t)}">Copy</button></span></h4><div style="font-size:14px">${esc(t)}</div></div>`).join('');
  });
  setTimeout(() => $('ctU')?.focus(), 50);
}

// ---------- past chats: search, pinned, filter by Space, pin / rename / move
function renderChats() {
  const v = $('v-chats');
  if (!S.chats) { v.innerHTML = noSync('your chats'); return; }
  const q = S.search.toLowerCase(), f = S.chatFilter;
  const spaces = S.status?.spaces || [];
  if (f !== 'all' && f !== 'pinned' && !spaces.some(x => x.id === f)) S.chatFilter = 'all';
  const list = S.chats.list.filter(c => (!q || (c.title + ' ' + c.preview).toLowerCase().includes(q)) && (S.chatFilter === 'all' || (S.chatFilter === 'pinned' ? c.pinned : c.spaceId === S.chatFilter)));
  const today = new Date(); today.setHours(0, 0, 0, 0); const T = today.getTime();
  const groups = [['📌 PINNED', c => c.pinned], ['TODAY', c => !c.pinned && c.updated >= T], ['YESTERDAY', c => !c.pinned && c.updated >= T - 864e5 && c.updated < T], ['THIS WEEK', c => !c.pinned && c.updated >= T - 7 * 864e5 && c.updated < T - 864e5], ['EARLIER', c => !c.pinned && c.updated < T - 7 * 864e5]];
  const kindTag = k => ({ mission: '⚑ Mission', routine: '⟳ Routine', brief: '☀ Brief', wrap: '☾ Wrap-up', phone: '📱 Phone' })[k] || '';
  const searchVal = $('chatSearch')?.value ?? S.search;
  v.innerHTML = `<div class="search-row"><input class="search" id="chatSearch" placeholder="Search ${S.chats.list.length} chats" value="${esc(searchVal)}"><button class="mv-btn" id="mapBtn" type="button" title="Mind map of your chats" aria-label="Mind map of your chats">${window.MapView?.LABEL || 'Map'}</button></div>
    <div class="chips" id="chatChips"><button data-cf="all" class="${S.chatFilter === 'all' ? 'on' : ''}">All</button><button data-cf="pinned" class="${S.chatFilter === 'pinned' ? 'on' : ''}">📌 Pinned</button>${spaces.map(x => `<button data-cf="${esc(x.id)}" class="${S.chatFilter === x.id ? 'on' : ''}"><i style="background:${esc(x.color)}"></i>${esc(x.name)}</button>`).join('')}</div>` +
    (list.length ? groups.map(([g, fn]) => { const items = list.filter(fn).sort((a, b) => g.includes('PINNED') ? b.pinned - a.pinned : 0); return items.length ? `<div class="group">${g}</div>` + items.map(c => `<div class="item" data-c="${esc(c.id)}">
      <span class="dots2">${(S.status?.busy || []).includes(c.id) ? '<span class="typing" title="Answering on your Mac"><i></i><i></i><i></i></span>' : (c.personas || []).slice(0, 3).map(p => `<i style="background:${esc(agentOf(p).color)}"></i>`).join('')}</span>
      <span class="main"><b>${esc(c.title)}</b><small>${esc(c.preview || '')}</small>${c.space ? `<span class="tag" style="color:${esc(c.space.color)}">${esc(c.space.name)}</span> ` : ''}${kindTag(c.kind) ? `<span class="tag" style="color:var(--muted)">${kindTag(c.kind)}</span>` : ''}</span>
      <span class="r">${ago(c.updated)}<br>${c.count}</span><button class="more" data-more="${esc(c.id)}" aria-label="More">⋯</button></div>`).join('') : ''; }).join('') : `<div class="empty"><b>Nothing here</b>${q ? 'Try other words.' : 'No chats match this filter.'}</div>`);
  const inp = $('chatSearch');
  inp.oninput = () => { S.search = inp.value; const pos = inp.selectionStart; renderChats(); const n = $('chatSearch'); n.focus(); n.setSelectionRange(pos, pos); };
}
$('v-chats').onclick = async e => {
  if (e.target.closest('#mapBtn') && window.MapView) return MapView.open({ chats: S.chats.list, spaces: S.status?.spaces || [], personas: agents(), iconFor: window.NexusIcons?.iconFor, onOpen: id => openChat(S.chats.list.find(x => x.id === id)) });   // 3.11
  const cf = e.target.closest('[data-cf]'); if (cf) { S.chatFilter = cf.dataset.cf; return renderChats(); }
  const more = e.target.closest('[data-more]'); if (more) return chatMenu(S.chats.list.find(x => x.id === more.dataset.more));
  const b = e.target.closest('[data-c]'); if (!b) return;
  openChat(S.chats.list.find(x => x.id === b.dataset.c));
};
async function openChat(c) {
  if (!c) return;
  S.openChat = { id: c.id, title: c.title }; store.set('openChat', S.openChat); S.scrollDown = true;
  setTab('chat');
  const r = await request('open_chat', { id: c.id });
  if (r.ok) { await loadSync(['chat:' + c.id]); S.scrollDown = true; renderChat(true); } else if (r.error !== 'timeout') toast(r.error);
}
// v3.3.2: tap one of your messages to edit it (optionally asking again) or delete it with its answer
function myMessageMenu(m) {
  if (!m?.convId || !m.ts || !S.openChat) return;
  sheet(`<h3>YOUR MESSAGE</h3>
    <button class="opt" data-mm="edit">✎ <b>Edit</b></button>
    <button class="opt" data-mm="again">↻ <b>Edit &amp; ask again</b><small style="margin-left:auto;color:var(--muted)">new answer</small></button>
    <button class="opt" data-mm="copy">⧉ <b>Copy</b></button>
    <button class="opt danger" data-mm="del">🗑 <b>Delete</b><small style="margin-left:auto;color:var(--muted)">with its answer</small></button>`, async e => {
    const b = e.target.closest('[data-mm]'); if (!b) return;
    closeSheet();
    const id = S.openChat.id, c = S.chatData[id];
    if (b.dataset.mm === 'copy') { navigator.clipboard?.writeText(m.content); return toast('Copied'); }
    if (b.dataset.mm === 'del') {
      if (!confirm('Delete this message and its answer?')) return;
      const r = await request('delete_message', { id, ts: m.ts }); if (!r.ok) return toast(reqErr(r));
      await loadSync(['chat:' + id]); return renderChat(true);
    }
    const again = b.dataset.mm === 'again';
    const t = await ask(again ? 'Edit & ask again' : 'Edit message', { value: m.content, multiline: true, ok: again ? 'Ask again' : 'Save' }); if (!t || t === m.content && !again) return;
    const mine = c?.messages?.find(x => x.ts === m.ts); if (mine) { mine.content = t; mine.edited = Date.now(); if (again) c.messages = c.messages.slice(0, c.messages.indexOf(mine) + 1); renderChat(true); }
    const r = await request('edit_message', { id, ts: m.ts, content: t, resend: again }); if (!r.ok) return toast(reqErr(r));
    if (again) toast('Answering again on your Mac…');
    await loadSync(['chat:' + id]); renderChat(true);
  });
}
function chatMenu(c) {
  if (!c) return;
  const spaces = S.status?.spaces || [];
  sheet(`<h3>${esc(c.title.toUpperCase())}</h3>
    <button class="opt" data-m="pin">📌 <b>${c.pinned ? 'Unpin' : 'Pin to top'}</b></button>
    <button class="opt" data-m="rename">✎ <b>Rename</b></button>
    <button class="opt" data-m="share">🔗 <b>Share as a link</b></button>
    <button class="opt danger" data-m="delete">🗑 <b>Delete chat</b></button>
    <h3 style="margin-top:12px">MOVE TO SPACE</h3>
    <button class="opt ${!c.spaceId ? 'on' : ''}" data-sp=""><i style="background:var(--muted)"></i><b>No space</b></button>
    ${spaces.map(x => `<button class="opt ${c.spaceId === x.id ? 'on' : ''}" data-sp="${esc(x.id)}"><i style="background:${esc(x.color)}"></i><b>${esc(x.name)}</b></button>`).join('')}`, async e => {
    const m = e.target.closest('[data-m]'), sp = e.target.closest('[data-sp]');
    if (m?.dataset.m === 'pin') { closeSheet(); c.pinned = c.pinned ? 0 : Date.now(); renderChats(); const r = await request('pin_chat', { id: c.id, on: !!c.pinned }); if (!r.ok) toast(reqErr(r)); }
    if (m?.dataset.m === 'delete') {
      closeSheet(); if (!confirm(`Delete “${c.title}”? It's deleted on your Mac too.`)) return;
      S.chats.list = S.chats.list.filter(x => x.id !== c.id); if (S.openChat?.id === c.id) { S.openChat = null; store.set('openChat', null); } renderChats();
      const r = await request('delete_chat', { id: c.id }); if (!r.ok) toast(reqErr(r)); else toast('Chat deleted');
      return;
    }
    if (m?.dataset.m === 'share') { closeSheet(); return shareChat(c); }   // 4.2.0
    if (m?.dataset.m === 'rename') { closeSheet(); const t = await ask('Rename chat', { value: c.title }); if (t) { c.title = t; renderChats(); const r = await request('rename_chat', { id: c.id, title: t }); if (!r.ok) toast(reqErr(r)); } }
    if (sp) { closeSheet(); const x = spaces.find(s => s.id === sp.dataset.sp); c.spaceId = x?.id || null; c.space = x ? { name: x.name, color: x.color } : null; renderChats(); const r = await request('move_chat', { id: c.id, spaceId: c.spaceId }); if (!r.ok) toast(reqErr(r)); }
  });
}
// 4.2.0 Share a chat as a link (read-only copy on the Nexus website). Only the words go: no pictures, files or memory.
async function shareChat(c) {
  if (!confirm(`Share “${c.title}” as a link?\n\nAnyone with the link can read this chat (not your pictures, files or memory). You can stop sharing it in Nexus on your computer: Settings → Profile → Shared links.`)) return;
  if (!S.chatData[c.id]) await loadSync(['chat:' + c.id]);
  const strip = t => String(t || '').replace(/\[\[conf:\d+\]\]/g, '').replace(/\[\[HANDOFF:[^\]]*\]\]/g, '').trim();
  const msgs = ((S.chatData[c.id] || {}).messages || []).filter(m => (m.role === 'user' || m.role === 'assistant') && !m.error && strip(m.content))
    .map(m => ({ role: m.role, content: strip(m.content).slice(0, 40000), agent: m.role === 'assistant' ? String(m.persona || m.agent || '') : '', ts: m.ts || null })).slice(-200);
  if (!msgs.length) return toast('This chat is empty (or hasn’t loaded yet).');
  const { data, error } = await sb.rpc('share_chat_create', { p_title: String(c.title || 'Chat').slice(0, 120), p_agent: msgs.find(m => m.agent)?.agent || '', p_messages: msgs, p_source: 'phone', p_show_name: false });
  if (error || !data?.ok) return toast(error ? (/share_chat_create|PGRST202/.test(error.message) ? 'Sharing isn’t switched on yet.' : error.message) : data.error);
  const url = 'https://apojidelegraphics.github.io/Nexus-28/share/?c=' + data.id;
  if (navigator.share) { try { await navigator.share({ title: c.title, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(url); toast('🔗 Link copied'); } catch { await ask('Your link', { value: url }); }
}
function noSync(what) {
  if (S.syncMissing) return `<div class="empty"><b>Almost there</b>Run the v1.7.1 Supabase SQL so your Mac can share ${what}.</div>`;
  return `<div class="empty"><b>Nothing from your Mac yet</b>Open Nexus on your Mac with the phone companion on. It shares ${what} within a minute.<br><br><button class="big ghost" data-sync>Ask my Mac to sync now</button></div>`;
}
document.addEventListener('click', async e => { const b = e.target.closest('[data-sync]'); if (!b) return; b.textContent = 'Syncing…'; const r = await request('sync'); await refresh(); if (!r.ok) toast(reqErr(r)); else b.textContent = 'Synced'; });

// ---------- study: due reviews (graded on your Mac's schedule), cram mode, practice quiz, decks you make or edit here
function renderStudy() {
  const v = $('v-study');
  if (S.space) return renderSpace();
  if (!S.study) { v.innerHTML = spacesBlock() + noSync('your flashcards'); return; }
  if (S.review) return renderReview();
  if (S.quiz) return renderQuiz();
  if (S.deckView) return renderDeck();
  const st = S.study.stats || {}, now = Date.now();
  const due = S.study.cards.filter(c => c.due <= now);
  v.innerHTML = `<div class="stats"><div><b>${due.length}</b><span>due now</span></div><div><b>${st.reviewedToday || 0}</b><span>today</span></div><div><b>${st.streak || 0}</b><span>day streak</span></div></div>
    <button class="big" id="revAll" ${due.length ? '' : 'disabled'}>${due.length ? `Review ${due.length} due card${due.length === 1 ? '' : 's'}` : 'All caught up 🎉'}</button>
    ${S.study.cards.length ? '<button class="big ghost" id="burst">⚡ 2-minute burst · 5 cards</button>' : ''}
    <div class="row2"><button class="big ghost" id="makeDeck">✨ Make a deck</button><button class="big ghost" id="scanDeck">📷 Scan notes</button></div>
    ${spacesBlock()}
    ${S.study.decks.length ? `<div class="group">DECKS</div>` + S.study.decks.map(d => { const dd = S.study.cards.filter(c => c.deckId === d.id && c.due <= now).length; return `<button class="item deck" data-deck="${esc(d.id)}">
      <span class="dots2"><i style="background:${esc(d.color)};width:10px;height:10px;border-radius:3px"></i></span>
      <span class="main"><b>${esc(d.name)}</b><small>${d.total} cards · ${d.mastered} mastered</small><div class="bar"><span style="width:${d.total ? Math.round(d.mastered / d.total * 100) : 0}%"></span></div></span>
      <span class="r ${dd ? 'due' : ''}">${dd ? dd + ' due' : '✓'}</span></button>`; }).join('') : '<div class="empty"><b>No decks yet</b>Tap ✨ Make a deck and say what to study.</div>'}`;
}
const shuffle = a => a.map(x => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map(x => x[1]);
$('v-study').onclick = async e => {
  const t = e.target.closest('button'); if (!ownClick(e, t)) return;
  const now = Date.now();
  if (S.space) return spaceClick(t);
  if (t.id === 'revAll' || t.dataset.rev) {
    const q = S.study.cards.filter(c => c.due <= now && (!t.dataset.rev || c.deckId === t.dataset.rev)).sort((a, b) => (a.reps ? 0 : 1) - (b.reps ? 0 : 1) || a.due - b.due).slice(0, 40);
    S.review = { q, i: 0, shown: false, done: 0, right: 0 }; return renderStudy();
  }
  if (t.id === 'burst') {   // v2.4 Study in short bursts: 5 cards, 2 minutes
    let q = S.study.cards.filter(c => c.due <= now).sort((a, b) => a.due - b.due);
    if (q.length < 5) q = [...q, ...S.study.cards.filter(c => c.due > now).sort((a, b) => (a.interval || 0) - (b.interval || 0))];
    S.review = { q: q.slice(0, 5), i: 0, shown: false, done: 0, right: 0, burst: true, endsAt: Date.now() + 120e3 };
    clearInterval(S.burstTimer); S.burstTimer = setInterval(() => { const r = S.review; if (!r?.burst) return clearInterval(S.burstTimer); if (Date.now() >= r.endsAt) { r.i = r.q.length; clearInterval(S.burstTimer); } if (S.tab === 'study') renderReview(); }, 1000);
    return renderStudy();
  }
  if (t.dataset.cram) { const q = shuffle(S.study.cards.filter(c => c.deckId === t.dataset.cram)); S.review = { q, i: 0, shown: false, done: 0, right: 0, cram: true }; return renderStudy(); }
  if (t.dataset.deck) { S.deckView = t.dataset.deck; return renderStudy(); }
  if (t.id === 'back') { if (S.review || S.quiz) { S.review = null; S.quiz = null; } else S.deckView = null; return renderStudy(); }
  if (t.dataset.quiz) return startQuiz(t.dataset.quiz);
  if (t.id === 'show') { S.review.shown = true; return renderReview(); }
  if (t.dataset.g !== undefined) return grade(+t.dataset.g);
  if (t.dataset.qa !== undefined && S.quiz) { const q = S.quiz.qs[S.quiz.i]; if (q.picked !== undefined) return; q.picked = +t.dataset.qa; if (q.picked !== q.answer) reviewCard(q.cardId, 0); return renderQuiz(); }
  if (t.id === 'qnext') { S.quiz.i++; return renderQuiz(); }
  if (t.id === 'makeDeck') return makeDeckSheet();
  if (t.id === 'scanDeck') { fileFor = 'scan'; return $('file').click(); }
  if (t.id === 'newDeck') { const n = await ask('New deck', { placeholder: 'Deck name', ok: 'Create' }); if (n) { const r = await request('deck_create', { name: n }); if (r.ok) { await loadSync(['study']); S.deckView = r.deckId; renderStudy(); } else toast(reqErr(r)); } return; }
  if (t.id === 'addCard') return cardSheet(null, S.deckView);
  if (t.dataset.card) return cardSheet(S.study.cards.find(c => c.id === t.dataset.card), S.deckView);
  if (t.dataset.space) return openSpace(t.dataset.space);
  if (t.id === 'spNew') return createSpace();
  if (t.id === 'spJoin') return joinSpace();
  if (t.id === 'spAsk') {   // 4.1.0
    const q = await ask('Ask my Spaces', { placeholder: 'What did my study group decide about the test?', ok: 'Ask', multiline: true }); if (!q || String(q).trim().length < 3) return;
    toast('Reading your Spaces…'); const r = await request('ask_spaces', { q: String(q).trim().slice(0, 1000) }, 150000);
    if (!r.ok) return toast(reqErr(r)); await loadSync(['chats']).catch(() => {}); if (r.convId) openChat({ id: r.convId, title: 'Ask my Spaces' }); return;
  }
};
function makeDeckSheet() {
  sheet(`<h3>MAKE A DECK</h3><label>What should it be about?</label><input class="field" id="mdTopic" placeholder="The French Revolution">
    <label>How many cards?</label><div class="chips" id="mdN">${[8, 10, 15, 20, 30].map(n => `<button data-n="${n}" class="${n === 10 ? 'on' : ''}">${n}</button>`).join('')}</div>
    <button class="big" id="mdGo" style="margin-top:12px">✨ Make it</button><div class="note">Your Mac writes the cards with Nexus and adds the deck. It takes about half a minute.</div>`, async e => {
    const n = e.target.closest('[data-n]'); if (n) { $('mdN').querySelectorAll('button').forEach(b => b.classList.toggle('on', b === n)); return; }
    if (e.target.id !== 'mdGo') return;
    const topic = $('mdTopic').value.trim(); if (topic.length < 3) return toast('What should the deck be about?');
    const count = +$('mdN').querySelector('.on').dataset.n;
    closeSheet(); toast(`Making ${count} cards about ${topic}…`);
    const r = await request('make_deck', { topic, count }, 240000);
    if (!r.ok) return toast(reqErr(r));
    await loadSync(['study']); toast(`✨ “${r.deck}” is ready: ${r.added} cards`); S.deckView = r.deckId; if (S.tab === 'study') renderStudy();
  });
  setTimeout(() => $('mdTopic')?.focus(), 50);
}
// 📷 Scan notes: a photo of notes, a textbook page or slides becomes a deck (your Mac reads it)
function scanSheet(photo) {
  sheet(`<h3>📷 SCAN NOTES</h3><img src="${photo.url}" alt="" style="width:100%;max-height:220px;object-fit:contain;border-radius:12px;border:1px solid rgba(var(--rgb),.25)">
    <label>Deck name (optional)</label><input class="field" id="scN" placeholder="e.g. Chapter 4 vocab">
    <label>How many cards?</label><div class="chips" id="scC">${[8, 12, 20].map(n => `<button data-n="${n}" class="${n === 12 ? 'on' : ''}">${n}</button>`).join('')}</div>
    <button class="big" id="scGo" style="margin-top:12px">✨ Make flashcards</button><button class="link" id="scNew">Use another photo</button>`, async e => {
    const n = e.target.closest('[data-n]'); if (n) { $('scC').querySelectorAll('button').forEach(b => b.classList.toggle('on', b === n)); return; }
    if (e.target.id === 'scNew') { closeSheet(); fileFor = 'scan'; return $('file').click(); }
    if (e.target.id !== 'scGo') return;
    const count = +$('scC').querySelector('.on').dataset.n, name = $('scN').value.trim();
    closeSheet(); toast('📷 Sending the photo…');
    try {
      const fileId = await upload(photo);
      toast('Reading your notes… about half a minute');
      const r = await request('scan_deck', { fileId, count, name }, 240000);
      if (!r.ok) return toast(reqErr(r));
      await loadSync(['study']); toast(`✨ “${r.deck}”: ${r.added} cards`); S.deckView = r.deckId; if (S.tab === 'study') renderStudy();
    } catch (err) { toast(err.message); }
  });
}
function cardSheet(card, deckId) {
  sheet(`<h3>${card ? 'EDIT CARD' : 'NEW CARD'}</h3><label>Front</label><textarea class="field" id="cfF" rows="2" placeholder="Question or term">${esc(card?.front || '')}</textarea>
    <label>Back</label><textarea class="field" id="cfB" rows="3" placeholder="Answer">${esc(card?.back || '')}</textarea>
    <button class="big" id="cfSave" style="margin-top:12px">${card ? 'Save' : 'Add card'}</button>${card ? '<button class="opt danger" id="cfDel">🗑 <b>Delete card</b></button>' : '<div class="note">Tip: add several, the sheet stays open.</div>'}`, async e => {
    if (e.target.closest('#cfDel')) { if (!confirm('Delete this card?')) return; closeSheet(); S.study.cards = S.study.cards.filter(c => c.id !== card.id); renderStudy(); const r = await request('card_delete', { id: card.id }); if (!r.ok) toast(reqErr(r)); return; }
    if (e.target.id !== 'cfSave') return;
    const front = $('cfF').value.trim(), back = $('cfB').value.trim(); if (!front || !back) return toast('Fill in both sides.');
    if (card) { closeSheet(); Object.assign(card, { front, back }); renderStudy(); const r = await request('card_edit', { id: card.id, front, back }); if (!r.ok) toast(reqErr(r)); return; }
    $('cfF').value = ''; $('cfB').value = ''; $('cfF').focus();
    const r = await request('add_cards', { deckId, cards: [{ front, back }] });
    if (r.ok) { toast(r.added ? 'Card added' : 'That card is already in the deck'); await loadSync(['study']); renderStudy(); } else toast(reqErr(r));
  });
}
function renderDeck() {
  const d = S.study.decks.find(x => x.id === S.deckView); const now = Date.now();
  if (!d) { S.deckView = null; return renderStudy(); }
  const cards = S.study.cards.filter(c => c.deckId === S.deckView);
  const due = cards.filter(c => c.due <= now).length;
  const when = c => { const t = c.due - now; if (t <= 0) return 'due'; const dd = t / 864e5; return dd < 1 ? 'today' : dd < 2 ? 'tomorrow' : `in ${Math.round(dd)} d`; };
  $('v-study').innerHTML = `<div class="thread-bar"><button class="hbtn" id="back">‹ Decks</button><b>${esc(d.name)}</b><button class="hbtn" id="addCard">＋ Card</button></div>
    <button class="big" data-rev="${esc(S.deckView)}" ${due ? '' : 'disabled'}>${due ? `Review ${due} due` : 'All caught up'}</button>
    <div class="row2"><button class="big ghost" data-cram="${esc(S.deckView)}" ${cards.length ? '' : 'disabled'}>⚡ Cram all ${cards.length}</button><button class="big ghost" data-quiz="${esc(S.deckView)}" ${cards.length >= 4 ? '' : 'disabled'}>Practice quiz</button></div>
    <div class="note" style="margin:-2px 2px 10px">Cram mode goes through every card now, without changing when they're due.</div>
    ${cards.map(c => `<button class="cardrow" data-card="${esc(c.id)}"><small class="${when(c) === 'due' ? 'due' : ''}">${when(c)}</small><b>${esc(c.front)}</b><span>${esc(c.back)}</span></button>`).join('') || '<div class="empty">No cards yet. Tap ＋ Card.</div>'}`;
}
function renderReview() {
  const r = S.review, v = $('v-study');
  if (r.i >= r.q.length) {
    v.innerHTML = `<div class="empty"><b>${r.burst ? '⚡ Burst done' : '🎉 ' + (r.cram ? 'Cram done' : 'Session done')}</b>${r.done} cards · ${r.right} remembered.${r.cram ? ' Your schedule stays the same.' : ' Your Mac schedules each card for later.'}<br><br><button class="big" id="back">Back</button></div>`; return;
  }
  const c = r.q[r.i];
  const left = r.burst ? Math.max(0, Math.ceil((r.endsAt - Date.now()) / 1000)) : 0;
  v.innerHTML = `<div class="thread-bar"><button class="hbtn" id="back">‹ Done</button><b>${r.cram ? '⚡ Cram' : r.burst ? `⚡ Burst · ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : ''}</b><span>${r.i + 1} / ${r.q.length}</span></div><div class="prog"><span style="width:${Math.round(r.i / r.q.length * 100)}%"></span></div>
    <div class="card" id="flip"><div class="f">${esc(c.front)}</div>${r.shown ? `<div class="bk">${esc(c.back)}</div>` : '<small>Tap to show the answer</small>'}</div>
    ${r.shown ? (r.cram ? `<div class="grades two"><button class="g0" data-g="0">Missed it</button><button class="g2" data-g="2">Got it</button></div>`
      : `<div class="grades">${['Again', 'Hard', 'Good', 'Easy'].map((l, g) => `<button class="g${g}" data-g="${g}">${l}<small>${esc(c.preview?.[g] || '')}</small></button>`).join('')}</div>`) : '<button class="big" id="show">Show answer</button>'}`;
  $('flip').onclick = () => { if (!r.shown) { r.shown = true; renderReview(); } };
}
// ---------- v2.4 offline flashcards: your decks are kept on the phone; reviews without a connection wait here and go
// to your Mac together when you're back online.
const reviewQueue = () => store.get('reviewQueue', []);
function applyQueued(study) {
  const q = reviewQueue(); if (!study || !q.length) return study;
  for (const it of q) { const c = study.cards.find(x => x.id === it.cardId); if (c) c.due = it.grade === 0 ? it.at + 10 * 60e3 : it.at + 864e5; }
  return study;
}
function reviewCard(cardId, g) {
  if (navigator.onLine) return request('review', { cardId, grade: g });
  store.set('reviewQueue', [...reviewQueue(), { cardId, grade: g, at: Date.now() }].slice(-300)); paintOffline();
}
async function flushReviews() {
  const q = reviewQueue(); if (!q.length || !navigator.onLine || !S.user) return;
  store.set('reviewQueue', []);
  const r = await request('review_batch', { items: q }, 90000);
  if (!r.ok && r.error !== 'timeout') store.set('reviewQueue', [...q, ...reviewQueue()].slice(-300));
  else toast(`☁ ${q.length} offline review${q.length === 1 ? '' : 's'} sent to your Mac`);
  paintOffline();
}
function paintOffline() {
  let b = $('offlineBar');
  const n = reviewQueue().length, off = !navigator.onLine;
  if (!off && !n) { b?.remove(); return; }
  if (!b) { b = document.createElement('div'); b.id = 'offlineBar'; b.className = 'notice warn'; $('notices').before(b); }
  b.textContent = off ? `📴 Offline · flashcards still work${n ? ` · ${n} review${n === 1 ? '' : 's'} will sync later` : ''}` : `☁ Sending ${n} offline review${n === 1 ? '' : 's'}…`;
}
addEventListener('online', () => { paintOffline(); flushReviews(); refresh(); });
addEventListener('offline', paintOffline);
function grade(g) {
  const r = S.review, c = r.q[r.i];
  r.done++; if (g >= 2) r.right++;
  if (!r.cram) {
    reviewCard(c.id, g);
    c.due = g === 0 ? Date.now() + 10 * 60e3 : Date.now() + 864e5; // until your Mac sends the real schedule
  }
  if (g === 0 && !r.burst && r.q.filter(x => x.id === c.id).length < 3) r.q.push({ ...c });
  r.i++; r.shown = false; renderReview();
}
function startQuiz(deckId) {
  const cards = S.study.cards.filter(c => c.deckId === deckId);
  S.quiz = { i: 0, qs: shuffle(cards).slice(0, 8).map(c => { const ch = shuffle([c.back, ...shuffle(cards.filter(x => x.id !== c.id && x.back !== c.back)).slice(0, 3).map(x => x.back)]); return { cardId: c.id, q: c.front, choices: ch, answer: ch.indexOf(c.back) }; }) };
  renderQuiz();
}
function renderQuiz() {
  const z = S.quiz, v = $('v-study');
  if (z.i >= z.qs.length) { const right = z.qs.filter(q => q.picked === q.answer).length; v.innerHTML = `<div class="empty"><b>${right} / ${z.qs.length}</b>${right === z.qs.length ? 'Perfect!' : 'Missed ones come back for review soon.'}<br><br><button class="big" id="back">Back</button></div>`; return; }
  const q = z.qs[z.i];
  v.innerHTML = `<div class="thread-bar"><button class="hbtn" id="back">‹ Quit</button><b></b><span>${z.i + 1} / ${z.qs.length}</span></div><div class="card" style="min-height:140px"><div class="f">${esc(q.q)}</div></div>
    <div class="qz">${q.choices.map((c, j) => `<button data-qa="${j}" class="${q.picked === undefined ? '' : j === q.answer ? 'right' : j === q.picked ? 'wrong' : ''}">${esc(c)}</button>`).join('')}</div>
    ${q.picked !== undefined ? '<button class="big" id="qnext">Next</button>' : ''}`;
}

// ---------- Shared Spaces: study with friends (invite code, feed, shared decks, ask Nexus for the group)
const nick = () => store.get('nick', '') || (S.user?.email || 'Friend').split('@')[0].slice(0, 24);
async function loadSpaces() {
  const { data, error } = await sb.from('shared_spaces').select('id,name,code,color,owner,created_at').order('created_at');
  if (error) { S.spacesMissing = /shared_spaces/.test(error.message); S.spaces = []; return; }
  S.spaces = data;
}
function spacesBlock() {
  if (S.spaces === null) { loadSpaces().then(() => { if (S.tab === 'study' && !S.space && !S.review && !S.quiz && !S.deckView) renderStudy(); }); return ''; }
  if (S.spacesMissing) return `<div class="group">SHARED SPACES</div><div class="note" style="margin:0 4px 8px">Run the v1.8 Supabase SQL to study with friends.</div>`;
  return `<div class="group">SHARED SPACES<button class="hbtn" id="spJoin">Join</button><button class="hbtn" id="spNew" style="margin-left:0">＋ New</button></div>` +
    (S.spaces.length ? `<button class="item" id="spAsk"><span class="dots2">✦</span><span class="main"><b>Ask my Spaces</b><small>One question across every Space you're in (your computer answers)</small></span></button>` : '') +
    (S.spaces.length ? S.spaces.map(x => `<button class="item" data-space="${esc(x.id)}"><span class="dots2"><i style="background:${esc(x.color)};width:10px;height:10px"></i></span><span class="main"><b>👥 ${esc(x.name)}</b><small>Code ${esc(x.code)}</small></span></button>`).join('')
      : `<div class="note" style="margin:0 4px 8px">Make a space, share its code with a friend, and study together: chat, share decks, see each other's streaks, and ask Nexus for the group.</div>`);
}
async function createSpace() {
  const name = await ask('New Shared Space', { placeholder: 'Bio study crew', ok: 'Next' }); if (!name) return;
  const n = await ask('Your name in the space', { value: nick(), ok: 'Create' }); if (!n) return;
  store.set('nick', n);
  const { data, error } = await sb.rpc('create_shared_space', { p_name: name, p_nickname: n, p_color: getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() });
  if (error) return toast(error.message);
  await loadSpaces(); openSpace(data.id);
  toast(`Share code ${data.code} with a friend`);
}
async function joinSpace() {
  const code = await ask('Join a Shared Space', { placeholder: 'Invite code (6 letters)', ok: 'Next' }); if (!code) return;
  const n = await ask('Your name in the space', { value: nick(), ok: 'Join' }); if (!n) return;
  store.set('nick', n);
  const { data, error } = await sb.rpc('join_shared_space', { p_code: code.replace(/\s/g, ''), p_nickname: n });
  if (error) return toast(error.message);
  await loadSpaces(); openSpace(data.id);
}
async function openSpace(id) {
  const sp = (S.spaces || []).find(x => x.id === id); if (!sp) { await loadSpaces(); if (!(S.spaces || []).some(x => x.id === id)) return toast('That space is gone.'); return openSpace(id); }
  S.space = sp; S.posts = []; S.members = []; S.chals = []; S.spaceSig = null;
  setTab('study');
  await loadSpace(); updateMyStats(); renderSpace(); $('main').scrollTop = $('main').scrollHeight;
}
async function loadSpace() {
  const id = S.space.id;
  sb.from('space_sessions').select('id,title,host,status,ends_at').eq('space_id', id).eq('status', 'live').order('created_at', { ascending: false }).limit(3)
    .then(({ data }) => { if (S.space?.id === id) S.lives = (data || []).filter(x => new Date(x.ends_at) > new Date()); });
  sb.rpc('space_challenges_for', { p_space: id }).then(({ data }) => { if (S.space?.id === id) { const c = data?.success ? data.challenges : []; if (JSON.stringify(c) !== JSON.stringify(S.chals || [])) { S.chals = c; S.spaceSig = null; if (S.tab === 'study' && !S.live) renderSpace(); } } });
  const [p, m] = await Promise.all([
    sb.from('shared_space_posts').select('id,user_id,nickname,kind,content,data,created_at').eq('space_id', id).order('created_at', { ascending: false }).limit(80),
    sb.from('shared_space_members').select('user_id,nickname,streak,reviewed_today,stats_day,updated_at').eq('space_id', id)]);
  if (S.space?.id !== id) return;
  if (!p.error) S.posts = p.data.reverse();
  if (!m.error) S.members = m.data;
}
let statsAt = 0;
async function updateMyStats() {
  if (!S.study || Date.now() - statsAt < 60e3) return;
  statsAt = Date.now();
  const st = S.study.stats || {};
  await sb.from('shared_space_members').update({ streak: st.streak || 0, reviewed_today: st.reviewedToday || 0, stats_day: new Date().toISOString().slice(0, 10), updated_at: new Date().toISOString() }).eq('user_id', S.user.id);
}
// ---------- Live study sessions (v2.1): everyone answers the same questions; points for right + fast
function quizFrom(cards, n = 12) {
  const pool = cards.filter(c => c.front && c.back);
  const wrongs = c => shuffle(pool.filter(x => x.back !== c.back).map(x => x.back)).filter((v, i, a) => a.indexOf(v) === i).slice(0, 3);
  return shuffle(pool).slice(0, n).map(c => { const choices = shuffle([c.back, ...wrongs(c)].map(x => String(x).slice(0, 200))); return { q: String(c.front).slice(0, 300), choices, answer: choices.indexOf(String(c.back).slice(0, 200)) }; });
}
async function openLive(id) { S.live = { id, i: 0, correct: 0, points: 0, picked: null, shownAt: Date.now() }; await liveLoad(); }
async function liveLoad() {
  if (!S.live) return;
  const [s, sc] = await Promise.all([sb.from('space_sessions').select('*').eq('id', S.live.id).single(), sb.from('space_session_scores').select('user_id,nickname,answered,correct,points').eq('session_id', S.live.id).order('points', { ascending: false })]);
  if (!S.live) return;
  if (s.error) { toast(s.error.message); S.live = null; return renderSpace(); }
  S.live.s = s.data; S.live.scores = sc.data || []; renderLive();
}
function renderLive() {
  const L = S.live, s = L.s, qs = s.questions, me = S.user.id, ended = s.status !== 'live' || new Date(s.ends_at) < new Date(), done = L.i >= qs.length || ended;
  const board = `<div class="lvboard"><div class="group" style="margin:4px 0">LEADERBOARD</div>${L.scores.map((x, i) => `<div class="lvrow ${x.user_id === me ? 'me' : ''}"><span>${['🥇', '🥈', '🥉'][i] || i + 1}</span><b>${esc(x.nickname)}</b><small>${x.correct}/${x.answered}</small><em>${x.points}</em></div>`).join('') || '<div class="note">No answers yet.</div>'}</div>`;
  const head = `<div class="thread-bar"><button class="hbtn" id="lvBack">‹</button><b>🏁 ${esc(s.title)}</b><span>${done ? '' : `${L.i + 1} / ${qs.length}`}</span></div>`;
  if (done) { $('v-study').innerHTML = head + `<div class="empty"><b>${ended ? 'Session over' : '🎉 You finished!'}</b>${L.correct} right · ${L.points} points</div>${board}${s.host === me && s.status === 'live' ? '<button class="big ghost" id="lvEnd" style="margin-top:10px">End for everyone</button>' : ''}`; return; }
  const q = qs[L.i];
  $('v-study').innerHTML = head + `<div class="prog"><span style="width:${Math.round(L.i / qs.length * 100)}%"></span></div><div class="card" style="min-height:130px"><div class="f">${esc(q.q)}</div><small>${L.points} points</small></div>
    <div class="qz">${q.choices.map((c, j) => `<button data-lva="${j}" class="${L.picked === null ? '' : j === q.answer ? 'right' : j === L.picked ? 'wrong' : ''}">${esc(c)}</button>`).join('')}</div>${board}`;
}
async function liveAnswer(j) {
  const L = S.live; if (!L || L.picked !== null) return;
  const q = L.s.questions[L.i]; L.picked = j;
  if (j === q.answer) { L.correct++; L.points += 100 + Math.max(0, Math.round(50 - (Date.now() - L.shownAt) / 200)); }
  renderLive();
  await sb.from('space_session_scores').upsert({ session_id: L.id, nickname: nick(), answered: L.i + 1, correct: L.correct, points: L.points, updated_at: new Date().toISOString() }, { onConflict: 'session_id,user_id' });
  setTimeout(() => { if (S.live !== L) return; L.i++; L.picked = null; L.shownAt = Date.now(); liveLoad(); }, 1000);
}

function renderSpace() {
  if (S.live) return renderLive();
  const sp = S.space, v = $('v-study'), me = S.user.id;
  const today = new Date().toISOString().slice(0, 10);
  const pending = S.rows.filter(r => r.kind === 'ask' && r.meta?.spaceId === sp.id && !S.rows.some(x => x.reply_to === r.id));
  const sig = JSON.stringify([sp.id, S.posts.map(p => p.id), S.members.map(m => m.nickname + m.streak + m.reviewed_today), pending.length, (S.lives || []).map(x => x.id), (S.chals || []).map(c => c.id + c.total)]);
  if (sig === S.spaceSig && v.querySelector('.sp-feed')) return;
  S.spaceSig = sig;
  const draft = $('spText')?.value || '', typing = document.activeElement?.id === 'spText', caret = $('spText')?.selectionStart;
  const nearBottom = $('main').scrollHeight - $('main').scrollTop - $('main').clientHeight < 160;
  v.innerHTML = `<div class="thread-bar"><button class="hbtn" id="spBack">‹</button><b>👥 ${esc(sp.name)}</b><button class="hbtn" id="spLive" title="Live study session">🏁</button><button class="hbtn" id="spChat">Chat</button><button class="hbtn" id="spInvite">Invite</button><button class="hbtn" id="spMore">⋯</button></div>
    ${(S.lives || []).map(x => `<div class="lvbanner"><span>🏁 LIVE</span><b>${esc(x.title)}</b><button class="hbtn on" data-live="${esc(x.id)}">Join</button></div>`).join('')}
    <div class="members">${S.members.sort((a, b) => b.streak - a.streak).map(m => `<div>${m.user_id === me ? '⭐ ' : ''}${esc(m.nickname)}<small>🔥 ${m.streak} · ${m.stats_day === today ? m.reviewed_today : 0} today</small></div>`).join('')}</div>
    ${chalHtml(S.chals || [])}
    <div class="sp-feed">${S.posts.map(p => {
      if (p.kind === 'join') return `<div class="post join">${esc(p.content)}</div>`;
      const mine = p.user_id === me;
      const head = `<div class="by">${p.kind === 'ai' ? `<i style="width:7px;height:7px;border-radius:50%;background:${esc(HEX.test(p.data?.color || '') ? p.data.color : 'var(--accent)')}"></i>` : ''}${esc(p.nickname)}${p.kind !== 'ai' && (S.owners || []).includes(p.user_id) ? ' <span title="Owner">👑</span>' : ''}<span>${ago(new Date(p.created_at).getTime())}</span></div>`;
      if (p.kind === 'deck') return `<div class="post ${mine ? 'me' : ''}">${head}<div class="deckshare"><div>🃏 <b>${esc(p.content)}</b><br><small class="note">${(p.data?.cards || []).length} card${(p.data?.cards || []).length === 1 ? "" : "s"}</small></div>${mine ? '' : `<button data-take="${esc(p.id)}">Add to my decks</button>`}</div></div>`;
      if (p.kind === 'ai') return `<div class="post msg ai" style="max-width:100%;width:100%" data-post="${esc(p.id)}">${head}${p.data?.q ? `<div class="note">↳ ${esc(p.data.q)}</div>` : ''}<div class="body">${md(p.content)}</div></div>`;
      return `<div class="post ${mine ? 'me' : ''}">${head.replace(/<\/div>$/, mine ? '</div>' : `<button class="rep" data-report="${esc(p.id)}" title="Report">⚑</button></div>`)}<div style="white-space:pre-wrap">${esc(p.content)}</div></div>`;
    }).join('') || '<div class="empty"><b>Say hi 👋</b>Share the invite code so friends can join.</div>'}
    ${pending.length ? `<div class="wait"><span class="dots"><i></i><i></i><i></i></span>${esc(short(agentOf(pending.at(-1).agent).name))} is thinking…</div>` : ''}</div>
    <textarea class="field" id="spText" rows="2" placeholder="Message the space…">${esc(draft)}</textarea>
    <div class="acts"><button id="spSend">Send</button><button id="spAsk">✨ Ask ${esc(short(agentOf(S.agent).name))}</button><button id="spDeck">🃏 Share a deck</button><button id="spAgent">Switch agent</button></div>`;
  v.querySelectorAll('[data-post]').forEach(el => { const p = S.posts.find(x => x.id === el.dataset.post); enhance(el.querySelector('.body'), 'post:' + p.id, { ts: 1 }, { onAsk: t => spaceAsk(t) }); });
  if (typing) { $('spText').focus(); try { $('spText').setSelectionRange(caret, caret); } catch {} }
  if (nearBottom) $('main').scrollTop = $('main').scrollHeight;
}
// v2.7 group challenges
const CHK = { cards: ['🃏', 'cards reviewed'], days: ['📅', 'study days'], focus: ['◷', 'focus minutes'] };
function chalHtml(list) {
  const live = list.filter(c => new Date(c.ends_at) > Date.now());
  return `<div class="chals">${list.filter(c => new Date(c.ends_at) > Date.now() - 2 * 864e5).map(c => { const pct = Math.min(100, Math.round(c.total / c.goal * 100)), done = c.total >= c.goal, over = new Date(c.ends_at) <= Date.now(), left = Math.max(0, Math.ceil((new Date(c.ends_at) - Date.now()) / 864e5));
    return `<div class="chal ${done ? 'done' : ''} ${over ? 'over' : ''}"><div class="chal-h"><b>${CHK[c.kind][0]} ${esc(c.title || c.goal + ' ' + CHK[c.kind][1])}</b><small>${done ? '🏆 Done' : over ? 'Ended' : left + 'd left'}</small>${c.mine ? `<button class="chal-x" data-chrm="${esc(c.id)}" aria-label="Remove challenge">✕</button>` : ''}</div>
      <div class="prog"><span style="width:${pct}%"></span></div><small class="note">${c.total} of ${c.goal} ${CHK[c.kind][1]}</small>
      ${c.board.length ? `<div class="chal-board">${c.board.slice(0, 4).map((m, i) => `<span class="${m.me ? 'me' : ''}">${['🥇', '🥈', '🥉'][i] || '·'} ${esc(m.nickname)} <b>${m.amount}</b></span>`).join('')}</div>` : '<small class="note">Nobody has started yet.</small>'}</div>`; }).join('')}
    ${live.length < 3 ? '<button class="link" id="chNew">🏁 Start a group challenge</button>' : ''}</div>`;
}
function chalSheet() {
  const sp = S.space;
  sheet(`<h3>GROUP CHALLENGE</h3><div class="note" style="margin:0 4px 8px">Everyone in ${esc(sp.name)} works toward one goal. Reviews and focus time on your Mac or here count automatically.</div>
    ${[['cards', 300, '🃏 Review cards together'], ['days', 5, '📅 Everyone studies N days'], ['focus', 300, '◷ Focus minutes together']].map(([k, g, l]) => `<button class="opt" data-ck="${k}" data-cg="${g}"><b>${l}</b><small>goal ${g} · this week</small></button>`).join('')}`, async e => {
    const b = e.target.closest('[data-ck]'); if (!b) return; closeSheet();
    const g = await ask('Goal', { value: b.dataset.cg, ok: 'Start' }); if (!g || !(+g > 0)) return;
    const { error } = await sb.from('space_challenges').insert({ space_id: sp.id, kind: b.dataset.ck, goal: Math.round(+g), ends_at: new Date(Date.now() + 7 * 864e5).toISOString() });
    if (error) return toast(/space_challenges/.test(error.message) && !/policy/.test(error.message) ? 'Challenges need the v2.7 Supabase SQL.' : /policy|row-level/.test(error.message) ? 'A space can run 3 challenges at once.' : error.message);
    spacePost({ kind: 'msg', content: `🏁 New group challenge: ${Math.round(+g)} ${CHK[b.dataset.ck][1]} this week. Let's go!` });
    loadSpace();
  });
}
async function spacePost(row) {
  const sb_ = relevant().find(m => SPACES.includes(m.scope) || EVERY.includes(m.scope)); if (sb_ || modText()) { toast(modText() || sb_.text); return false; }
  const { error } = await sb.from('shared_space_posts').insert({ space_id: S.space.id, nickname: nick(), ...row });
  if (error) toast(error.message); else { await loadSpace(); renderSpace(); $('main').scrollTop = $('main').scrollHeight; }
  return !error;
}
async function spaceAsk(text) {
  const sp = S.space;
  if (!await spacePost({ kind: 'msg', content: text.slice(0, 4000) })) return;
  const context = S.posts.filter(p => p.kind === 'msg' || p.kind === 'ai').slice(-8).map(p => `${p.nickname}: ${String(p.content).slice(0, 300)}`).join('\n');
  const { error } = await sb.from('relay_messages').insert({ direction: 'to_desktop', kind: 'ask', agent: S.agent, content: text.slice(0, 8000), meta: { spaceId: sp.id, spaceName: sp.name, nick: nick(), context, ...targetMeta() } });
  if (error) return toast(error.message);
  if (!online()) toast('Your Mac answers when Nexus is open there.');
  refresh();
}
async function spaceClick(t) {
  if (t.dataset?.report) { const p = S.posts.find(x => x.id === t.dataset.report); if (p) reportSheet('post', p.id, p.content); return; }
  const sp = S.space;
  if (t.dataset.live) return openLive(t.dataset.live);
  if (t.id === 'chNew') return chalSheet();
  if (t.dataset.chrm) { if (!confirm('Remove this challenge for everyone?')) return; await sb.from('space_challenges').delete().eq('id', t.dataset.chrm); S.chals = []; return loadSpace(); }
  if (t.id === 'lvAns' || t.dataset.lva !== undefined) return liveAnswer(+t.dataset.lva);
  if (t.id === 'lvBack') { S.live = null; S.spaceSig = null; return renderSpace(); }
  if (t.id === 'lvEnd') { await sb.from('space_sessions').update({ status: 'ended' }).eq('id', S.live.id); return liveLoad(); }
  if (t.id === 'spLive') {
    if (!S.study?.decks.length) return toast('Make a deck first.');
    return sheet(`<h3>🏁 LIVE STUDY SESSION</h3><div class="note" style="margin:0 4px 8px">Everyone in ${esc(sp.name)} answers the same quiz, with a live leaderboard. Pick a deck:</div>${S.study.decks.filter(d => d.total >= 3).map(d => `<button class="opt" data-ld="${esc(d.id)}"><i style="background:${esc(d.color)}"></i><b>${esc(d.name)}</b><small>${d.total} cards</small></button>`).join('') || '<div class="note">Decks need 3+ cards.</div>'}`, async e => {
      const b = e.target.closest('[data-ld]'); if (!b) return; closeSheet();
      const d = S.study.decks.find(x => x.id === b.dataset.ld), questions = quizFrom(S.study.cards.filter(c => c.deckId === d.id));
      const { data, error } = await sb.from('space_sessions').insert({ space_id: sp.id, host_name: nick(), title: d.name.slice(0, 80), questions, ends_at: new Date(Date.now() + 15 * 60e3).toISOString() }).select('id').single();
      if (error) return toast(/space_sessions/.test(error.message) ? 'Live sessions need the v2.1 Supabase SQL.' : error.message);
      spacePost({ kind: 'msg', content: `🏁 Started a live study session: ${d.name}. Tap Join!` });
      openLive(data.id);
    });
  }
  if (t.id === 'spBack') { S.space = null; return renderStudy(); }
  if (t.id === 'spChat') return spaceChat(S.space);   // 4.0
  if (t.id === 'spInvite') {
    const text = `Join my Nexus Shared Space "${sp.name}" in N28C: code ${sp.code}\n${location.origin + location.pathname}`;
    if (navigator.share) navigator.share({ title: 'N28C', text }).catch(() => {}); else { navigator.clipboard?.writeText(text); toast(`Copied. Code: ${sp.code}`); }
    return;
  }
  if (t.id === 'spMore') {
    return sheet(`<h3>${esc(sp.name.toUpperCase())}</h3><div class="center">Invite code</div><div class="center code">${esc(sp.code)}</div>
      <button class="opt" data-x="nick">✎ <b>Change my name</b><small>${esc(nick())}</small></button><button class="opt danger" data-x="leave">🚪 <b>Leave space</b></button>${sp.owner === S.user.id ? '<button class="opt danger" data-x="del">🗑 <b>Delete space for everyone</b></button>' : ''}`, async e => {
      const b = e.target.closest('[data-x]'); if (!b) return; closeSheet();
      if (b.dataset.x === 'nick') { const n = await ask('Your name', { value: nick() }); if (n) { store.set('nick', n); await sb.from('shared_space_members').update({ nickname: n.slice(0, 24) }).eq('user_id', S.user.id); await loadSpace(); renderSpace(); } }
      if (b.dataset.x === 'leave' && confirm(`Leave ${sp.name}?`)) { await sb.from('shared_space_members').delete().eq('space_id', sp.id).eq('user_id', S.user.id); S.space = null; await loadSpaces(); renderStudy(); }
      if (b.dataset.x === 'del' && confirm(`Delete ${sp.name} and its messages for everyone?`)) { await sb.from('shared_spaces').delete().eq('id', sp.id); S.space = null; await loadSpaces(); renderStudy(); }
    });
  }
  if (t.id === 'spSend') { const v = $('spText').value.trim(); if (!v) return; if (await spacePost({ kind: 'msg', content: v.slice(0, 4000) })) $('spText').value = ''; }
  if (t.id === 'spAsk') { const v = $('spText').value.trim(); if (!v) return toast('Type a question first'); $('spText').value = ''; spaceAsk(v); }
  if (t.id === 'spAgent') pickAgent(() => { S.spaceSig = null; renderSpace(); });
  if (t.id === 'spDeck') {
    if (!S.study?.decks.length) return toast('You have no decks to share yet.');
    sheet(`<h3>SHARE A DECK</h3>${S.study.decks.map(d => `<button class="opt" data-d="${esc(d.id)}"><i style="background:${esc(d.color)}"></i><b>${esc(d.name)}</b><small>${d.total} cards</small></button>`).join('')}`, async e => {
      const b = e.target.closest('[data-d]'); if (!b) return; closeSheet();
      const d = S.study.decks.find(x => x.id === b.dataset.d);
      const cards = S.study.cards.filter(c => c.deckId === d.id).slice(0, 150).map(c => ({ front: c.front.slice(0, 400), back: c.back.slice(0, 600) }));
      spacePost({ kind: 'deck', content: d.name.slice(0, 60), data: { cards } });
    });
  }
  if (t.dataset.take) {
    const p = S.posts.find(x => x.id === t.dataset.take); t.disabled = true; t.textContent = 'Adding…';
    const r = await request('add_cards', { deck: p.content, cards: p.data?.cards || [] });
    t.textContent = r.ok ? '✓ Added' : 'Try again'; if (!r.ok) { t.disabled = false; toast(reqErr(r)); } else loadSync(['study']);
  }
}

// ---------- Mac: Send to Mac, clipboard bridge, missions, notifications
function renderMac() {
  const v = $('v-mac'), st = S.status || {}, d = S.sendDraft;
  const keep = { st: $('sendText')?.value, su: $('sendUrl')?.value, mg: $('mGoal')?.value, ct: $('clipOut')?.value };
  if (keep.st !== undefined) d.text = keep.st; if (keep.su !== undefined) d.url = keep.su;
  const m = st.mission, running = m && !['done', 'error'].includes(m.status);
  const pr = st.push?.prefs;
  const ob = (S.outbox || []).slice(0, 8);
  // 3.9: switch between your Mac and PC right here, or let N28C pick whichever one is on
  const autoOn = S.target === 'auto', inUse = chosenDevice() && devFresh(chosenDevice()) ? chosenDevice() : S.devices.find(devFresh);
  const switcher = S.devices.length ? `<div class="panel comp-switch"><h4>YOUR COMPUTERS<span>${S.devices.filter(devFresh).length} ON</span></h4>
      <div class="comp-list">${S.devices.map(d => `<button class="comp-btn ${(!autoOn && S.target === d.id) || (autoOn && inUse?.id === d.id) ? 'on' : ''}" data-comp="${esc(d.id)}"><b>${devIcon(d)} ${d.platform === 'windows' ? 'PC' : 'Mac'}</b><small><span class="dot ${devFresh(d) ? 'live' : ''}"></span>${esc(devName(d))}</small><small>${devFresh(d) ? (autoOn && inUse?.id === d.id ? 'answering now' : 'on') : 'off · seen ' + ago(d.seen)}</small></button>`).join('')}</div>
      <label class="tgl" style="border:0;padding:4px 2px"><span>Switch automatically<br><small class="note" style="margin:0">Use whichever computer is on${S.devices.length > 1 ? ', so if one is asleep the other answers' : ''}</small></span><input type="checkbox" id="compAuto" ${autoOn ? 'checked' : ''}></label></div>` : '';
  v.innerHTML = switcher + `
    ${ob.length ? `<div class="panel"><h4>FROM YOUR MAC<span>${ob.length}</span></h4>${ob.map(i => `<div class="obi"><div>${i.text ? `<div class="obt">${esc(i.text)}</div>` : ''}${i.url ? `<a href="${esc(i.url)}" target="_blank" rel="noopener">${esc(i.url.replace(/^https?:\/\//, '').slice(0, 60))}</a>` : ''}<small>${ago(i.at)}</small></div>
      <button data-obcopy="${esc(i.id)}">Copy</button><button data-obdel="${esc(i.id)}">✕</button></div>`).join('')}</div>` : ''}
    <div class="panel"><h4>SEND TO MAC</h4>
      <textarea class="field" id="sendText" rows="3" placeholder="Text, a note, a question…">${esc(d.text)}</textarea>
      <input class="field" id="sendUrl" style="margin-top:6px" placeholder="Link (optional)" value="${esc(d.url)}" inputmode="url">
      ${d.photo ? `<div class="photo" style="margin-top:8px"><img src="${d.photo.url}" alt=""><span>Photo</span><button id="sendUnphoto">✕</button></div>` : ''}
      <div class="send-row"><button class="link" id="sendPhoto">${d.photo ? 'Change photo' : '＋ Add a photo'}</button><button class="big send-mac" data-send="save">Send to Mac ➤</button></div>
      <div class="note" style="margin:8px 2px 4px">Or have your Mac…</div>
      <div class="acts"><button data-send="ask">💬 Ask Nexus</button><button data-send="summarize">✨ Summarize</button><button data-send="open" ${d.url ? '' : 'disabled'}>🌐 Open the link</button><button data-send="clipboard">📋 Copy it</button></div></div>

    <div class="panel"><h4>CLIPBOARD</h4>
      <div class="row2"><button class="big ghost" id="clipGet" style="margin:0">⬇ Get Mac's clipboard</button><button class="big ghost" id="clipPut" style="margin:0">⬆ Send my clipboard</button></div>
      ${S.clip ? `<div class="cliptext">${esc(S.clip.text || '(the Mac clipboard has no text)')}</div>${S.clip.text ? '<button class="link" id="clipCopy">Copy to this phone</button>' : ''}
        ${S.clip.recent?.length ? `<div class="note" style="margin-top:6px">Recent on your Mac (tap to copy here)</div>${S.clip.recent.map((t, i) => `<button class="clipitem" data-ci="${i}">${esc(t.replace(/\s+/g, ' ').slice(0, 90))}</button>`).join('')}` : ''}` : '<div class="note" style="margin-top:8px">Copy something on your Mac, then get it here, or send what you copied on your phone to your Mac.</div>'}
    </div>

    <div class="panel mstatus"><h4>MISSIONS${running ? '<span>● running</span>' : ''}</h4>
      ${m ? `<b>⚑ ${esc(m.title)}</b><div class="prog"><span style="width:${Math.round(Math.min(1, m.elapsed / m.budget) * 100)}%"></span></div>
        <div class="note">${esc(m.status === 'done' ? 'Done: the report is ready' : m.status === 'error' ? 'Stopped: ' + m.error : `Round ${m.round} · ${m.activity || 'working'} · ${Math.max(0, Math.round((m.budget - m.elapsed) / 60e3))} min left`)}</div>
        <div class="row2" style="margin-top:8px"><button class="big ghost" data-open="${esc(m.convId)}" style="margin:0">Watch it</button>${running ? '<button class="big ghost" id="mEnd" style="margin:0">End now</button>' : ''}</div>` : ''}
      ${running ? '' : `<div class="tpl">${(st.templates || []).map((t, i) => `<button data-tpl="${i}">${esc(t.icon)} ${esc(t.name)}</button>`).join('')}</div>
        <textarea class="field" id="mGoal" rows="3" placeholder="Give Paragon a goal: research, plan, compare…">${esc(keep.mg ?? '')}</textarea>
        <div class="chips" id="mMin" style="margin-top:8px">${[10, 20, 30, 60].map(n => `<button data-min="${n}" class="${n === (S.mMin || 20) ? 'on' : ''}">${n} min</button>`).join('')}</div>
        <button class="big" id="mStart">⚑ Start mission</button><div class="note">Paragon works on your Mac in the background. You'll get a notification when the report is ready.</div>`}
    </div>

    <div class="panel"><h4>NOTIFICATIONS${pushOn() ? '<span>on</span>' : ''}</h4>${notifyBlock(pr)}</div>

    <div class="panel"><h4>YOUR MAC</h4><span class="note">Nexus '28 ${esc(st.version || '')} · ${online() ? 'online now' : S.lastSeen ? 'last seen ' + ago(S.lastSeen) + ' ago' : 'offline'} · synced ${st.at ? ago(st.at) + ' ago' : '—'}</span>
      ${st.theme ? `<div class="note" style="margin-top:6px"><i style="display:inline-block;width:9px;height:9px;border-radius:50%;background:var(--accent);margin-right:6px"></i>Theme: ${esc(st.theme.name)} · orb: ${esc(st.theme.skin || 'aurora')} — matches your Mac (change them there in Settings)</div>` : ''}
      <button class="big ghost" data-sync>Sync now</button></div>`;
}
let pushState = store.get('push', null);
const pushOn = () => !!pushState?.on && typeof Notification !== 'undefined' && Notification.permission === 'granted';
function notifyBlock(pr) {
  const can = 'serviceWorker' in navigator && 'PushManager' in window;
  if (!can && isIOS && !standalone()) return `<div class="note">To get notifications on iPhone, add N28C to your Home Screen: tap <b>Share</b> → <b>Add to Home Screen</b>, then open N28C from there and come back here.</div>`;
  if (!can) return `<div class="note">This browser doesn't support notifications.</div>`;
  if (!S.status?.push?.key) return `<div class="note">Update Nexus on your Mac to v1.8 to get notifications.</div>`;
  if (!pushOn()) return `<div class="note">Get a buzz when an answer, mission or routine is ready, when friends post in your Shared Spaces, plus a study reminder and an evening streak-saver.</div><button class="big" id="pushOn">🔔 Turn on notifications</button>`;
  const p = pr || {};
  const row = (k, label, sub) => `<label class="tgl"><span>${label}<small>${sub}</small></span><input type="checkbox" data-pk="${k}" ${p[k] ? 'checked' : ''}></label>`;
  const time = (k, label, sub) => `<label class="tgl"><span>${label}<small>${sub}</small></span><input type="checkbox" data-pt="${k}" ${p[k] ? 'checked' : ''}><input type="time" data-ptime="${k}" value="${esc(p[k] || (k === 'study' ? '19:00' : '20:30'))}" ${p[k] ? '' : 'disabled'}></label>`;
  return row('replies', 'Answers', 'When an answer is ready and N28C is closed') + row('missions', 'Missions', 'When a mission finishes') + row('routines', 'Routines', 'Morning Brief, Wrap-up and your routines') + row('spaces', 'Shared Spaces', 'When friends post') + row('visitors', '👀 Profile visitors', 'When someone looks at your profile') +
    time('study', '📚 Study reminder', 'If cards are due') + time('streak', "🔥 Streak-saver", "If your streak would end tonight (tap for 3 quick cards)") +
    `<div class="row2" style="margin-top:8px"><button class="big ghost" id="pushTest" style="margin:0">Send a test</button><button class="big ghost" id="pushOff" style="margin:0">Turn off</button></div><div class="note">Your Mac sends these, so it needs to be on (asleep is OK for a while).</div>`;
}
const b64u = s => { const p = '='.repeat((4 - s.length % 4) % 4), b = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(b, c => c.charCodeAt(0)); };
async function enablePush() {
  try {
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') return toast('Notifications are blocked. Allow them in Settings for this app.');
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (sub && pushState?.key !== S.status.push.key) { await sub.unsubscribe(); sub = null; }
    sub ||= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u(S.status.push.key) });
    const device = store.get('device', null) || ('d' + Math.random().toString(36).slice(2, 10)); store.set('device', device);
    const { error } = await sb.from('companion_sync').upsert({ key: 'push:' + device, data: { sub: sub.toJSON(), ua: navigator.userAgent.slice(0, 160), at: Date.now() }, updated_at: new Date().toISOString() }, { onConflict: 'user_id,key' });
    if (error) throw error;
    pushState = { on: true, key: S.status.push.key, device }; store.set('push', pushState);
    renderMac(); toast('Notifications on 🔔');
  } catch (e) { toast('Could not turn on notifications: ' + e.message); }
}
async function disablePush() {
  try { const reg = await navigator.serviceWorker.ready; const sub = await reg.pushManager.getSubscription(); await sub?.unsubscribe(); } catch {}
  if (pushState?.device) await sb.from('companion_sync').delete().eq('key', 'push:' + pushState.device);
  pushState = null; store.set('push', null); renderMac();
}
async function setPrefs(patch) { const r = await request('set_prefs', { prefs: patch }); if (r.ok && S.status?.push) { S.status.push.prefs = r.prefs; } else if (!r.ok) toast(reqErr(r)); }
// 3.9: pick a computer, or let it switch by itself
function setTarget(t) { S.target = t; store.set('target', t); paintHeader(); renderMac(); }
$('v-mac').addEventListener('change', e => {
  if (e.target.id === 'compAuto') { if (e.target.checked) { setTarget('auto'); toast('Switching automatically: whichever computer is on answers.'); } else { const d = S.devices.find(devFresh) || S.devices[0]; if (d) { setTarget(d.id); toast(`${devName(d)} answers from now on.`); } } return; }
  const t = e.target;
  if (t.dataset.pk) setPrefs({ [t.dataset.pk]: t.checked });
  if (t.dataset.pt) { const tm = $('v-mac').querySelector(`[data-ptime="${t.dataset.pt}"]`); tm.disabled = !t.checked; setPrefs({ [t.dataset.pt]: t.checked ? tm.value : '' }); }
  if (t.dataset.ptime) setPrefs({ [t.dataset.ptime]: t.value });
});
$('v-mac').onclick = async e => {
  const cb = e.target.closest('[data-comp]'); if (cb) { const d = S.devices.find(x => x.id === cb.dataset.comp); setTarget(cb.dataset.comp); toast(`${devIcon(d)} ${devName(d)} answers from now on${devFresh(d) ? '' : ' (it’s off right now, so another one steps in)'}.`); return; }
  const t = e.target.closest('button'); if (!t) return;
  const d = S.sendDraft;
  if (t.dataset.obcopy) { const i = S.outbox.find(x => x.id === t.dataset.obcopy); try { await navigator.clipboard.writeText(i.text || i.url); toast('Copied'); } catch { toast("Couldn't copy here"); } return; }
  if (t.dataset.obdel) { S.outbox = S.outbox.filter(x => x.id !== t.dataset.obdel); renderMac(); request('outbox_remove', { id: t.dataset.obdel }); return; }
  if (t.id === 'sendPhoto') { d.text = $('sendText').value; d.url = $('sendUrl').value; fileFor = 'send'; return $('file').click(); }
  if (t.id === 'sendUnphoto') { d.photo = null; return renderMac(); }
  if (t.dataset.send) {
    d.text = $('sendText').value.trim(); d.url = $('sendUrl').value.trim();
    if (!d.text && !d.url && !d.photo) return toast('Add some text, a link or a photo.');
    if (d.url && !/^https?:\/\//i.test(d.url)) d.url = 'https://' + d.url;
    t.disabled = true; const label = t.textContent; t.textContent = 'Sending…';
    try {
      const fileId = d.photo ? await upload(d.photo) : null;
      const r = await request('inbox', { action: t.dataset.send, text: d.text, url: d.url, ...(fileId ? { fileId } : {}), agent: S.agent });
      if (!r.ok) throw new Error(reqErr(r));
      toast(r.done || 'Sent'); S.sendDraft = { text: '', url: '', photo: null }; renderMac();
    } catch (err) { toast(err.message); t.disabled = false; t.textContent = label; }
    return;
  }
  if (t.id === 'clipGet') { t.textContent = 'Getting…'; const r = await request('clip_get', {}, 20000); if (r.ok) { S.clip = r; renderMac(); } else { toast(reqErr(r)); t.textContent = "⬇ Get Mac's clipboard"; } }
  if (t.id === 'clipCopy') { try { await navigator.clipboard.writeText(S.clip.text); toast('Copied to this phone'); } catch { toast("Couldn't copy here"); } }
  if (t.dataset.ci !== undefined) { try { await navigator.clipboard.writeText(S.clip.recent[+t.dataset.ci]); toast('Copied to this phone'); } catch { toast("Couldn't copy here"); } }
  if (t.id === 'clipPut') {
    let text = '';
    try { text = await navigator.clipboard.readText(); } catch {}
    if (!text) text = await ask('Send to your Mac clipboard', { multiline: true, placeholder: 'Paste or type here', ok: 'Send' }) || '';
    if (!text) return;
    const r = await request('clip_set', { text }); toast(r.ok ? '📋 On your Mac clipboard' : reqErr(r));
  }
  if (t.dataset.tpl !== undefined) { const tp = S.status.templates[+t.dataset.tpl]; $('mGoal').value = tp.goal.replace(/\{(\w+)\}/g, (m, k) => `[${(tp.fields || []).find(f => f.key === k)?.label || k}]`); S.mMin = tp.minutes; $('mGoal').focus(); return; }
  if (t.dataset.min) { S.mMin = +t.dataset.min; $('mMin').querySelectorAll('button').forEach(b => b.classList.toggle('on', b === t)); return; }
  if (t.id === 'mStart') {
    const goal = $('mGoal').value.trim(); if (goal.length < 6) return toast('Describe the mission in a sentence or two.');
    if (/\[[^\]]+\]/.test(goal)) return toast('Fill in the [blanks] first.');
    t.disabled = true; t.textContent = 'Starting…';
    const r = await request('mission_start', { goal, minutes: S.mMin || 20 });
    if (!r.ok) { toast(reqErr(r)); t.disabled = false; t.textContent = '⚑ Start mission'; return; }
    await loadSync(['status', 'chats']); toast('⚑ Mission started'); openChat({ id: r.convId, title: r.title ? 'Mission: ' + r.title : 'Mission' });
  }
  if (t.id === 'mEnd') { if (confirm('End the mission now? Paragon writes the report with what it has.')) { const r = await request('mission_end'); if (!r.ok) toast(reqErr(r)); } }
  if (t.dataset.open) openChat({ id: t.dataset.open, title: S.status.mission?.title ? 'Mission: ' + S.status.mission.title : 'Mission' });
  if (t.id === 'pushOn') enablePush();
  if (t.id === 'pushOff') disablePush();
  if (t.id === 'pushTest') { const r = await request('push_test'); toast(r.ok ? (r.sent ? 'Sent. It should arrive in a few seconds.' : "Your Mac couldn't reach this phone. Turn notifications off and on again.") : reqErr(r)); }
};

// ---------- you (4.0.1: one page: your profile card + account + Cirkts shop + stats, then the rest)
function renderYou() {
  const v = $('v-you'), st = S.status;
  if (!S.pfLoading && Date.now() - (S.pfAt || 0) > 45e3) { S.pfLoading = true; S.pfAt = Date.now(); loadProfilePanel().finally(() => { S.pfLoading = false; }); }
  const ch = st?.challenge;
  v.innerHTML = `<div id="pfPanel">${S.pfHtml || youFallback()}</div>
    <div id="shopPanel">${shopHtml()}</div>
    ${ch ? `<div class="panel challenge"><h4>TODAY'S CHALLENGE</h4><b>${esc(ch.icon)} ${esc(ch.text)}</b><div class="prog"><span style="width:${Math.round(ch.progress / ch.n * 100)}%"></span></div><span class="note">${ch.done ? '✓ Done' : `${ch.progress}/${ch.n} · +${ch.bonus} Cirkts`}${ch.streak > 1 ? ` · 🔥 ${ch.streak}-day streak` : ''}</span></div>` : ''}
    ${st?.quests ? `<div class="panel quests"><h4>TODAY'S QUESTS <small style="float:right;color:var(--muted)">${st.quests.all ? 'all done ✓' : `${st.quests.done}/3 · +${st.quests.bonus} for all`}</small></h4>${st.quests.list.map(q => `<div class="q-row ${q.done ? 'done' : ''}"><i>${q.done ? '✓' : esc(q.icon)}</i><span>${esc(q.text)}</span><small>${q.done ? 'done' : `${q.progress}/${q.n}`}</small><b>+${q.reward}</b></div>`).join('')}</div>` : ''}
    ${st?.stats ? `<div class="panel"><h4>STATS &amp; ACHIEVEMENTS</h4><div class="stats in"><div><b>${st.stats.points.toLocaleString()}</b><span>Cirkts earned</span></div><div><b>${st.stats.streak}</b><span>day streak</span></div><div><b>${st.stats.achievements}/${st.stats.achievementsTotal}</b><span>achievements</span></div></div>
      ${st.stats.recent?.length ? `<div class="ach" style="margin-top:8px">${st.stats.recent.map(a => `<span>${esc(a.icon)} ${esc(a.name)}</span>`).join('')}</div>` : ''}</div>` : ''}
    <div id="frPanel">${S.frHtml || ''}</div>
    ${st ? planBlock(st) : ''}
    <div class="panel"><h4>READ-ALOUD VOICE</h4>${voiceBlock()}</div>
    ${st ? `<div class="panel"><h4>ROUTINES</h4>${(st.routines || []).map(r => `<div class="rt"><div><b>${esc(r.kind === 'brief' ? '☀ ' : r.kind === 'wrap' ? '☾ ' : '⟳ ')}${esc(r.name)}</b><small>${esc(r.enabled ? r.when : 'Off')}${r.lastRun ? ' · last ' + ago(r.lastRun) : ''}</small></div><label class="tgl" style="border:0;padding:0;flex:none"><input type="checkbox" data-ren="${esc(r.id)}" ${r.enabled ? 'checked' : ''} title="On / off"></label><button data-run="${esc(r.id)}">${r.running ? 'Running…' : 'Run'}</button></div>`).join('') || '<span class="note">No routines yet.</span>'}</div>` : noSync('your stats and routines')}
    <div class="panel"><h4>RELEASE NOTES</h4><label class="tgl" style="border:0;padding:0"><span><b>✉ Email me what's new</b><small class="note" style="display:block">One short email per Nexus release. Unsubscribe anytime.</small></span><input type="checkbox" id="clOn" ${S.clSub ? 'checked' : ''}></label><a class="link" href="../whats-new/feed.xml" target="_blank" rel="noopener">RSS feed</a></div>
    ${shareBlock()}
    ${feedbackBlock()}
    <div style="text-align:center"><a class="link" href="../status/" target="_blank" rel="noopener">● Nexus status</a> · <a class="link" href="../terms/" target="_blank" rel="noopener">Terms</a><br><span class="note">${esc(S.user?.email || '')}</span><br><button class="link" id="reqAccess">🔑 Request access</button> · <button class="link" id="out">Sign out</button><br><span class="note" style="opacity:.7">N28C by Apoji Delegraphics · models by Apoji Minds · © ${new Date().getFullYear()} Apoji Group</span></div>`;
  shopOrbs();
}
// before the profile loads: your picture and name from the account (never a "sign in" message: you are signed in)
function youFallback() {
  const NC = window.NexusCosmetics, me = S.me || {}, owner = (S.owners || []).includes(S.user?.id);
  const card = NC ? NC.card({ username: me.username || '', nickname: me.nickname || me.username || nick(), avatar_url: me.avatar_url || '', owner, online: true, style: {} }) : `<b>${esc(me.nickname || me.username || nick())}</b>`;
  return `<div class="panel pf-wrap">${card}${youButtons()}<span class="note">Loading your profile…</span></div>`;
}
const youPres = () => { const cur = S.pf?.card?.style?.presence || 'online'; return `<div class="pf-pres2">${[['online', 'Online'], ['idle', 'Idle'], ['dnd', 'Do not disturb'], ['invisible', 'Invisible']].map(([k, l]) => `<button data-pres="${k}" class="${cur === k ? 'on' : ''}"><i class="nxp-on nxp-p-${k}"></i>${l}</button>`).join('')}</div>`; };
const youButtons = () => youPres() + `<div class="row2 pf-btns"><button class="hbtn" id="pfEdit">Edit profile</button><button class="hbtn" id="picBtn">${S.me?.avatar_url ? 'Change picture' : 'Add a picture'}</button><button class="hbtn" id="acctBtn">Account</button><input type="file" id="picIn" accept="image/*" hidden></div>`;
// 4.0: your profile card, Cirkts and friends (straight from your Nexus account; your computer doesn't have to be on)
async function loadProfilePanel() {
  const NC = window.NexusCosmetics; if (!NC || !S.user) return;
  const [a, f, vis] = await Promise.all([sb.rpc('apoji_account'), sb.rpc('my_friends'), sb.rpc('my_profile_visitors', { p_days: 7 })]);
  if (a.error) { S.pfHtml = `<div class="panel pf-wrap">${youFallback().replace('Loading your profile…', esc(/apoji_account|function/i.test(a.error.message) ? 'Your profile needs the 4.0 database update.' : 'Couldn\'t load your profile. Pull down to try again.'))}</div>`; paintYou(); return; }
  const acc = a.data || {}, cz = acc.cirkts || {}, fr = f.data || {};
  S.pf = acc; S.cz = cz;
  const card = acc.card ? { ...acc.card, self: true, online: true, avatar_url: acc.card.avatar_url || S.me?.avatar_url || '', nickname: acc.card.nickname || S.me?.nickname || acc.card.username } : null;
  const fc = p => `<div class="fr-it" data-fview="${esc(p.username || '')}" role="button">${NC.card(p, { size: 'mini' })}</div>`;   // 4.0.4: tap to see their whole profile
  S.pfHtml = `<div class="panel pf-wrap">${card ? NC.card(card) : ''}${youButtons()}
    <div class="cz-row"><div><span>CIRKTS</span><br><b>${(cz.balance || 0).toLocaleString()}</b></div><small>${(cz.earned || 0).toLocaleString()} earned<br>${(cz.spent || 0).toLocaleString()} spent</small></div>
    ${vis?.data?.ok ? `<div class="pv-row"><span>PROFILE VISITORS · THIS WEEK</span><b>${(vis.data.total || 0).toLocaleString()}</b><div class="pv-avs">${(vis.data.visitors || []).slice(0, 6).map(v => v.hidden ? '<i title="someone">?</i>' : `<span role="button" data-fview="${esc(v.username || '')}" title="${esc(v.name || v.username || '')}">${NC.avatarHtml(v.avatar_url, v.name || v.username, v.frame, 26, { custom: v.custom, frameImg: v.frame_img })}</span>`).join('')}</div></div>` : ''}</div>`;
  S.frHtml = f.error ? '' : `<div class="panel"><h4>FRIENDS <small style="float:right;color:var(--muted)">${(fr.friends || []).length}</small></h4>
    ${(fr.incoming || []).length ? `<div class="note">Want to be friends:</div><div class="fr-list">${fr.incoming.map(p => `${fc(p)}<div class="fr-acts"><button class="pri" data-fryes="${esc(p.id)}">Accept</button><button data-frno="${esc(p.id)}">Decline</button></div>`).join('')}</div>` : ''}
    ${(fr.friends || []).length ? `<div class="fr-list">${fr.friends.map(fc).join('')}</div>` : '<div class="note">No friends yet. Add someone by their username.</div>'}
    <form class="pl-add" data-fradd style="margin-top:8px"><input placeholder="Username, like @alex" maxlength="40" autocomplete="off"><button>Add</button></form></div>`;
  paintYou();
}
function paintYou() { const el = document.getElementById('pfPanel'); if (el) el.innerHTML = S.pfHtml || youFallback(); const fr = document.getElementById('frPanel'); if (fr) fr.innerHTML = S.frHtml || ''; const sh = document.getElementById('shopPanel'); if (sh) sh.innerHTML = shopHtml(); shopOrbs(); }
function shopOrbs() {   // live previews for orb skins in the shop
  (S.shopOrbs || []).forEach(o => o.stop?.()); S.shopOrbs = [];
  if (!window.NexusOrb) return;
  document.querySelectorAll('#shopPanel canvas.nxp-skin').forEach(c => { try { S.shopOrbs.push(window.NexusOrb.create(c, { color: getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#3dffa0', minimal: true, skin: c.dataset.skin })); } catch {} });
}
// 4.0.1 the Cirkts shop on your phone: buy anything, use profile items right here, orb skins and app themes go to your computer
S.shopK = S.shopK || 'frame';
function shopHtml() {
  const NC = window.NexusCosmetics; if (!NC || !S.cz) return '';
  const owned = new Set(S.cz.owned || []), all = !!(S.admin && S.status?.shop?.all), style = S.pf?.card?.style || {};
  const shop = S.status?.shop || {};
  const boss = (S.owners || []).includes(S.user?.id), own = it => it.owner ? boss : (all || it.price === 0 || owned.has(it.id));
  const using = it => it.kind === 'skin' ? shop.skin === it.key : it.kind === 'theme' ? shop.theme === (it.free ? it.key : 'shop-' + it.key) : style[it.kind] === it.id;
  const sea = NC.season ? NC.season() : { month: 0, items: [] }, seaOk = x => !x.months || x.months.includes(sea.month) || owned.has(x.id);   // 4.1.0 limited items
  const items = (S.shopK === 'limited' ? sea.items : NC.CATALOG.filter(x => x.kind === S.shopK && seaOk(x))).filter(x => (!x.owner || boss) && !x.beta).sort((x, y) => (x.free ? 0 : 1) - (y.free ? 0 : 1) || x.price - y.price);   // 4.0.6: Make your own is built on the computer (beta)
  const none = ['frame', 'ptheme', 'font', 'color', 'banner'].includes(S.shopK) ? `<button class="sh-it own ${!style[S.shopK] ? 'using' : ''}" data-shnone="1"><div class="sh-sw"><span class="note">None</span></div><b>None</b><small>${!style[S.shopK] ? 'In use' : 'Use'}</small></button>` : '';
  return `<div class="panel"><h4>CIRKTS SHOP <small style="float:right;color:#ffd36b">${(S.cz.balance || 0).toLocaleString()}</small></h4>
    <div class="sh-tabs">${NC.KINDS.map(([k, l]) => `<button class="${k === S.shopK ? 'on' : ''}" data-shk="${k}">${esc(l)}</button>`).join('')}</div>
    ${S.shopK === 'limited' ? `<div class="note" style="margin-bottom:8px"><b>${esc(sea.name)} only.</b> Leaves the shop in ${sea.daysLeft} day${sea.daysLeft === 1 ? '' : 's'}; yours to keep.</div>` : ''}
    ${S.shopK === 'pack' ? `<div class="sh-packs">${(NC.PACKS || []).map(p => { const its = p.items.map(NC.item).filter(Boolean), have = its.filter(own).length, pr = NC.packPrice(p, id => own(NC.item(id) || {})); const card = S.pf?.card || {};
      return `<div class="sh-pack">${NC.packSwatch(p, { name: card.style?.display_name || card.nickname || 'You', username: card.username, avatar_url: card.avatar_url || S.me?.avatar_url || '' })}<div class="row2" style="justify-content:space-between;align-items:center;gap:8px"><div><b>${esc(p.name)}</b><br><small class="note">${have} of ${its.length} yours</small></div>${pr.left.length ? `<button class="hbtn pri" data-shpack="${esc(p.id)}" data-price="${pr.price}">${pr.price.toLocaleString()} Cirkts</button>` : `<button class="hbtn pri" data-shusepack="${esc(p.id)}">Use set</button>`}</div></div>`; }).join('')}</div>` : `<div class="sh-grid">${none}${items.map(it => `<button class="sh-it ${own(it) ? 'own' : ''} ${using(it) ? 'using' : ''}" data-shit="${esc(it.id)}"><div class="sh-sw">${NC.swatch(it)}</div><b>${esc(it.name)}</b><small>${using(it) ? 'In use' : it.free ? 'Free · use' : own(it) ? 'Owned · use' : it.price.toLocaleString() + ' Cirkts'}</small></button>`).join('')}</div>`}
    ${S.shopK === 'banner' && own(NC.item('banner:custom')) ? `<div class="sh-custom"><b>Your own image</b><span class="note">A wide picture or GIF, up to 2 MB.</span><div class="row2" style="gap:6px"><button class="hbtn" id="banPick">${style.banner_url ? 'Change image' : 'Upload an image'}</button>${style.banner_url ? '<button class="hbtn" id="banRm">Remove</button>' : ''}<input type="file" id="banIn" accept="image/*" hidden></div></div>` : ''}
    ${S.shopK === 'color' && own(NC.item('color:custom')) ? `<div class="sh-custom"><b>Your own color</b><div class="row2" style="gap:8px;align-items:center"><input type="color" id="nmA" value="${esc(style.name_a || '#ff5ea8')}"><label style="display:flex;gap:4px;align-items:center"><input type="checkbox" id="nmFade" ${style.name_b ? 'checked' : ''}> fade</label><input type="color" id="nmB" value="${esc(style.name_b || '#5cc8ff')}"><button class="hbtn" id="nmSave">Use it</button></div></div>` : ''}
    ${S.shopK === 'ptheme' && own(NC.item('ptheme:custom')) ? `<div class="sh-custom"><b>Your own colors</b><div class="row2" style="gap:8px;align-items:center"><input type="color" id="colA" value="${esc(style.theme_a || '#3dffa0')}"><input type="color" id="colB" value="${esc(style.theme_b || '#0b1a2a')}"><button class="hbtn" id="colSave">Use these</button></div></div>` : ''}
    <span class="note">${S.shopK === 'pack' ? 'A set is a matching look. Buying one gets the pieces you don\'t have yet for 25% less. The orb skin and app theme go to your computer.' : S.shopK === 'skin' || S.shopK === 'theme' ? 'Orb skins and app themes are used on your computer (it has to be on). N28C follows its theme.' : 'Tap something you own to use it. Tap something new twice to buy it.'}</span></div>`;
}
$('v-you').addEventListener('click', async e => {
  const b = e.target.closest('[data-shk],[data-shit],[data-shnone],[data-pres],[data-shpack],[data-shusepack],#pfEdit,#banPick,#banRm,#colSave,#nmSave'); if (!b) return; e.stopPropagation();
  if (b.dataset.shpack || b.dataset.shusepack) {   // 4.0.6: sets
    const NC = window.NexusCosmetics, id = b.dataset.shpack || b.dataset.shusepack, p = NC.pack(id); if (!p) return;
    if (b.dataset.shpack) {
      const price = +b.dataset.price;
      if (b.dataset.sure !== '1') { b.dataset.sure = '1'; const was = b.textContent; b.textContent = (S.cz?.balance || 0) >= price ? 'Tap again to buy' : `Need ${(price - (S.cz?.balance || 0)).toLocaleString()} more`; setTimeout(() => { if (b.isConnected) { delete b.dataset.sure; b.textContent = was; } }, 3500); return; }
      const { data, error } = await sb.rpc('cirkts_buy_pack', { p_pack: id });
      if (error || !data?.ok) return toast(error ? (/cirkts_buy_pack/.test(error.message) ? 'Sets need the 4.0.6 database update.' : error.message) : data?.error || 'Couldn\'t buy it');
      S.cz = { ...S.cz, ...data };
    }
    const owned = new Set(S.cz?.owned || []), all = !!(S.admin && S.status?.shop?.all), mine = it => all || it.price === 0 || owned.has(it.id);
    const st = {}, comp = [];
    for (const iid of p.items) { const it = NC.item(iid); if (!it || !mine(it)) continue; if (it.kind === 'skin' || it.kind === 'theme') comp.push(it); else st[it.kind] = iid; }
    const { data, error } = await sb.rpc('profile_style_set', { p_style: st });
    for (const it of comp) await request('shop_use', { kind: it.kind, key: it.key }).catch(() => null);
    toast(error ? error.message : data?.ok === false ? data.error : `${p.name} set on`); S.pfAt = 0; loadProfilePanel(); return;
  }
  const setStyle = async (st, ok) => { const { data, error } = await sb.rpc('profile_style_set', { p_style: st }); toast(error ? error.message : data?.ok ? ok : data?.error || 'That didn\'t work'); S.pfAt = 0; loadProfilePanel(); };
  if (b.dataset.pres) { const { data, error } = await sb.rpc('set_my_presence', { p_status: b.dataset.pres }); toast(error ? (/set_my_presence/.test(error.message) ? 'Status needs the 4.0.4 database update.' : error.message) : data?.ok ? 'Status: ' + b.textContent.trim() : data?.error || 'That didn\'t work'); S.pfAt = 0; loadProfilePanel(); return; }
  if (b.id === 'nmSave') return setStyle({ color: 'color:custom', name_a: document.getElementById('nmA').value, name_b: document.getElementById('nmFade').checked ? document.getElementById('nmB').value : '' }, 'Name color saved');
  if (b.id === 'banPick') return document.getElementById('banIn')?.click();
  if (b.id === 'banRm') return setStyle({ banner: '', banner_url: '' }, 'Banner removed');
  if (b.id === 'colSave') return setStyle({ ptheme: 'ptheme:custom', theme_a: document.getElementById('colA').value, theme_b: document.getElementById('colB').value }, 'Colors saved');
  if (b.dataset.shk) { S.shopK = b.dataset.shk; paintYou(); return; }
  if (b.id === 'pfEdit') {
    const style = S.pf?.card?.style || {};
    const status = await ask('Your status', { value: style.status_text || '', placeholder: 'Studying for finals', ok: 'Next' }); if (status === null || status === undefined) return;
    const disp = await ask('Your display name (what people see)', { value: style.display_name || '', placeholder: S.me?.nickname || S.me?.username || 'Your name', ok: 'Next' }); if (disp === null || disp === undefined) return;
    const pron = await ask('Your pronouns (optional)', { value: style.pronouns || '', placeholder: 'they/them', ok: 'Next' }); if (pron === null || pron === undefined) return;
    const bio = await ask('Your bio', { value: style.bio || '', placeholder: 'A line about you', ok: 'Save', multiline: true }); if (bio === null || bio === undefined) return;
    const { data, error } = await sb.rpc('profile_style_set', { p_style: { status_text: String(status).slice(0, 60), display_name: String(disp).trim().slice(0, 32), pronouns: String(pron).slice(0, 24), bio: String(bio).slice(0, 160) } });
    toast(error ? error.message : data?.ok ? 'Profile saved' : data?.error || 'That didn\'t work'); S.pfAt = 0; loadProfilePanel(); return;
  }
  if (b.dataset.shnone) { const { data, error } = await sb.rpc('profile_style_set', { p_style: { [S.shopK]: '' } }); toast(error ? error.message : data?.ok ? 'Done' : data?.error || 'That didn\'t work'); loadProfilePanel(); return; }
  const NC = window.NexusCosmetics, it = NC?.item(b.dataset.shit); if (!it) return;
  const owned = new Set(S.cz?.owned || []), all = !!(S.admin && S.status?.shop?.all), mine = all || it.price === 0 || owned.has(it.id);
  if (!mine) {
    if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.querySelector('small').textContent = (S.cz?.balance || 0) >= it.price ? `Tap again: buy for ${it.price.toLocaleString()}` : `Need ${(it.price - (S.cz?.balance || 0)).toLocaleString()} more`; setTimeout(() => { if (b.isConnected) { delete b.dataset.sure; b.querySelector('small').textContent = it.price.toLocaleString() + ' Cirkts'; } }, 3500); return; }
    const { data, error } = await sb.rpc('cirkts_buy', { p_item: it.id });
    if (error || !data?.ok) return toast(error?.message || data?.error || 'Couldn\'t buy it');
    S.cz = { ...S.cz, ...data }; toast(`Bought ${it.name}`);
  }
  if (it.kind === 'wtheme') {   // 4.3.0 widget themes are for the desktop widgets on your computer
    await sb.rpc('profile_wtheme_set', { p_item: it.id }).catch?.(() => {});
    const r = await request('shop_use', { kind: 'wtheme', key: it.id });
    toast(r.ok ? `Your widgets use ${it.name} now` : reqErr(r)); loadProfilePanel(); return;
  }
  if (it.kind === 'skin' || it.kind === 'theme') {
    const r = await request('shop_use', { kind: it.kind, key: it.key });
    toast(r.ok ? `Using ${it.name} on your computer` : reqErr(r)); if (r.ok) await loadSync(['status']); loadProfilePanel(); return;
  }
  const { data, error } = await sb.rpc('profile_style_set', { p_style: { [it.kind]: it.id } });
  toast(error ? error.message : data?.ok ? `Using ${it.name}` : data?.error || 'That didn\'t work'); loadProfilePanel();
}, true);
$('v-you').addEventListener('click', async e => {
  const b = e.target.closest('[data-fryes],[data-frno]'); if (!b) return; e.stopPropagation();
  const { data } = await sb.rpc('friend_respond', { p_user: b.dataset.fryes || b.dataset.frno, p_accept: !!b.dataset.fryes });
  toast(data?.ok ? (b.dataset.fryes ? 'You\'re friends now' : 'Declined') : 'That didn\'t work'); loadProfilePanel();
}, true);
$('v-you').addEventListener('click', async e => {   // 4.0.4: a friend's whole profile card
  const f = e.target.closest('[data-fview]'); if (!f || !f.dataset.fview || e.target.closest('button')) return;
  const { data, error } = await sb.rpc('profile_card', { p_username: f.dataset.fview });
  if (error || data?.ok === false) return toast(error?.message || data?.error || 'Couldn\'t open that profile');
  const pc = data.card || data; if (pc.id && pc.id !== S.user?.id) sb.rpc('profile_visit', { p_user: pc.id }).then(() => {}, () => {});   // 4.1.0 visitors
  sheet(`<h3>PROFILE</h3>${window.NexusCosmetics.card(pc)}${window.NexusCosmetics.detailsHtml ? window.NexusCosmetics.detailsHtml(pc) : ''}`);
});
$('v-you').addEventListener('submit', async e => {
  const f = e.target.closest('[data-fradd]'); if (!f) return; e.preventDefault();
  const u = f.querySelector('input').value.trim(); if (!u) return;
  const { data, error } = await sb.rpc('friend_request', { p_username: u });
  toast(error ? error.message : data?.ok ? (data.status === 'friend' ? 'You\'re friends now' : 'Request sent') : data?.error || 'That didn\'t work');
  f.querySelector('input').value = ''; loadProfilePanel();
});
// 4.0 Spaces chat (space_messages): a sheet with the Space's chat, refreshed every few seconds while it's open
async function spaceChat(sp) {
  const NC = window.NexusCosmetics; let msgs = [], people = {}, timer = null, last = 0;
  const pr = await sb.rpc('space_people', { p_space: sp.id }); (pr.data || []).forEach(p => { people[p.id] = p; });
  const draw = () => { const l = document.getElementById('sc2List'); if (!l) return; const near = l.scrollHeight - l.scrollTop - l.clientHeight < 80;
    l.innerHTML = msgs.map(m => { const p = people[m.user_id] || { nickname: 'Member', style: {} }; return `<div class="sc2-m ${m.user_id === S.user.id ? 'me' : ''}">${NC ? NC.avatarHtml(p.avatar_url, p.nickname || p.username, p.style?.frame, 28, { custom: p.style?.custom, frameImg: p.style?.frame_img }) : ''}<div class="sc2-b">${NC ? NC.nameHtml(p.nickname || p.username || 'Member', p.style || {}) : ''}${esc(m.deleted ? '(removed)' : m.body)}<time>${new Date(m.created_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</time></div></div>`; }).join('') || '<div class="empty">Start the conversation. Only people in this Space see it.</div>';
    if (near) l.scrollTop = l.scrollHeight; };
  const load = async () => { let q = sb.from('space_messages').select('id,user_id,body,deleted,created_at').eq('space_id', sp.id).order('id', { ascending: false }).limit(60); if (last) q = sb.from('space_messages').select('id,user_id,body,deleted,created_at').eq('space_id', sp.id).gt('id', last).order('id');
    const { data, error } = await q; if (error) { const l = document.getElementById('sc2List'); if (l) l.innerHTML = `<div class="empty">${esc(/space_messages/.test(error.message) ? 'The Spaces chat needs the 4.0 update.' : error.message)}</div>`; return; }
    const rows = last ? data : (data || []).reverse(); if (!rows.length && last) return; rows.forEach(m => { if (!msgs.some(x => x.id === m.id)) msgs.push(m); }); last = Math.max(last, ...msgs.map(m => m.id), 0);
    if (rows.some(m => !people[m.user_id])) { const r = await sb.rpc('space_people', { p_space: sp.id }); (r.data || []).forEach(p => { people[p.id] = p; }); } draw(); };
  sheet(`<div class="sc2"><h3>${esc(sp.name)} · Chat</h3><div class="sc2-list" id="sc2List"><div class="note">Loading…</div></div><div class="sc2-in"><textarea class="field" id="sc2In" maxlength="2000" placeholder="Message…"></textarea><button class="sc2-send" data-x="send">Send</button></div></div>`, async e => {
    if (e.target.closest('[data-x="send"]')) { const t = document.getElementById('sc2In'), v = t.value.trim(); if (!v) return; t.value = ''; const { error } = await sb.from('space_messages').insert({ space_id: sp.id, body: v }); if (error) { t.value = v; toast(error.message); } load(); }
  }, () => clearInterval(timer));
  await load(); timer = setInterval(load, 4000);
}
// 4.0: your weekly goals and reminders, the same ones as on your computer (tick, add, finish, snooze)
function planBlock(st) {
  const p = st.plan; if (!p) return `<div class="panel" id="plan"><h4>GOALS &amp; REMINDERS</h4><div class="note">Update Nexus on your ${esc(whichComputer())} to see your goals and reminders here.</div></div>`;
  const g = p.goals?.items || [], r = p.reminders || [], done = g.filter(x => x.done).length;
  const when = at => { const d = new Date(at), t = new Date(); const day = d.toDateString() === t.toDateString() ? 'Today' : d.toDateString() === new Date(Date.now() + 864e5).toDateString() ? 'Tomorrow' : d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' }); return `${day} ${d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`; };
  return `<div class="panel plan" id="plan"><h4>THIS WEEK <small>${g.length ? `${done}/${g.length}` : ''}</small></h4>
    ${g.length ? `<div class="prog"><span style="width:${Math.round(done / g.length * 100)}%"></span></div><ul class="pl-goals">${g.map(x => `<li class="${x.done ? 'done' : ''}"><button class="pl-tick" data-gtog="${esc(x.id)}" aria-label="${x.done ? 'Not done' : 'Done'}">${x.done ? '✓' : ''}</button><span>${esc(x.text)}</span><button class="pl-x" data-grm="${esc(x.id)}" aria-label="Remove">×</button></li>`).join('')}</ul>` : '<div class="note">No goals this week yet.</div>'}
    <form class="pl-add" data-gadd><input placeholder="Add a goal for this week" maxlength="140"><button>Add</button></form>
  </div>
  <div class="panel plan" id="reminders"><h4>REMINDERS <small>${r.length || ''}</small></h4>
    ${r.length ? `<ul class="pl-rems">${r.map(x => `<li><div><b>${esc(x.title)}</b><small>${esc(when(x.at))}</small></div><button data-rsnz="${esc(x.id)}">+1 h</button><button data-rdone="${esc(x.id)}">Done</button></li>`).join('')}</ul>` : '<div class="note">Nothing coming up.</div>'}
    <form class="pl-add" data-radd><input placeholder="Remind me to…" maxlength="200"><select><option value="in 1 hour">In an hour</option><option value="tonight">Tonight</option><option value="tomorrow morning">Tomorrow morning</option><option value="next week">Next week</option></select><button>Add</button></form>
  </div>`;
}
async function planOp(op, meta) {
  const r = await request(op, meta, 20000);
  if (!r?.ok && r?.error !== 'timeout') toast(r?.error || 'That didn\'t work.'); else if (r?.error === 'timeout') toast(`Your ${whichComputer()} will do it when Nexus is open there.`);
  setTimeout(refresh, 600);
}
$('v-you').addEventListener('click', e => {
  const b = e.target.closest('[data-gtog],[data-grm],[data-rdone],[data-rsnz]'); if (!b) return; e.stopPropagation();
  if (b.dataset.gtog) { const li = b.closest('li'); li.classList.toggle('done'); b.textContent = li.classList.contains('done') ? '✓' : ''; return planOp('goal_toggle', { id: b.dataset.gtog }); }
  if (b.dataset.grm) { b.closest('li').remove(); return planOp('goal_remove', { id: b.dataset.grm }); }
  if (b.dataset.rdone) { b.closest('li').remove(); return planOp('reminder_done', { id: b.dataset.rdone }); }
  if (b.dataset.rsnz) { b.textContent = '…'; return planOp('reminder_snooze', { id: b.dataset.rsnz, minutes: 60 }); }
}, true);
$('v-you').addEventListener('submit', e => {
  const f = e.target.closest('[data-gadd],[data-radd]'); if (!f) return; e.preventDefault();
  const v = f.querySelector('input').value.trim(); if (!v) return;
  if (f.dataset.gadd !== undefined) planOp('goal_add', { text: v }); else planOp('reminder_add', { note: v, when: f.querySelector('select').value });
  f.querySelector('input').value = ''; toast('Added');
});
// 3.12 Share to Nexus (an iPhone Shortcut in the share sheet) and the home-screen widget (Scriptable). Each uses its own
// key that can only do that one thing; keys are shown once, and you can remove them here any time.
function shareBlock() {
  const k = S.shareSt, fresh = S.shareFresh || {}, inbox = S.inbox || [];
  const keyRow = (kind, label, sub) => { const st = k?.[kind];
    return `<div class="rt"><div><b>${label}</b><small>${st ? `Made ${ago(Date.parse(st.at))}${st.last_used ? ' · last used ' + ago(Date.parse(st.last_used)) : ' · not used yet'}` : sub}</small></div>${st ? `<button data-skrm="${kind}">Remove</button>` : ''}<button data-skmake="${kind}">${st ? 'New key' : 'Make a key'}</button></div>
      ${fresh[kind] ? `<div class="key-once"><code>${esc(fresh[kind])}</code><button data-skcopy="${kind}">Copy</button><small class="note">Shown once. ${kind === 'share' ? 'Paste it into the Shortcut below.' : 'Paste it into the widget’s Parameter.'}</small></div>` : ''}`; };
  return `<div class="panel" id="sharePanel"><h4>SHARE TO NEXUS</h4>
    ${k === undefined ? '<div class="note">Loading…</div>' : k === null ? '<div class="note">Needs the 3.12 Supabase SQL.</div>' : keyRow('share', 'Share key', 'Lets an iPhone Shortcut drop text, links and pictures into your Nexus inbox')}
    <details class="how"><summary>Set up the Shortcut (2 minutes)</summary><ol>
      <li>Open <b>Shortcuts</b> → <b>+</b>. Name it <b>Share to Nexus</b>. Tap <b>ⓘ</b> and turn on <b>Show in Share Sheet</b> (accepts Text, URLs, Safari web pages).</li>
      <li>Add <b>Get Contents of URL</b>. URL: <code>${esc(SUPABASE_URL)}/rest/v1/rpc/share_drop</code></li>
      <li>Tap <b>Show More</b>: Method <b>POST</b>. Headers: <code>apikey</code> = <code>${esc(SUPABASE_KEY)}</code>, and <code>Content-Type</code> = <code>application/json</code>.</li>
      <li>Request Body <b>JSON</b>, three Text fields: <code>p_key</code> = your share key, <code>p_kind</code> = <code>share</code>, <code>p_text</code> = <b>Shortcut Input</b>.</li>
      <li>Add <b>Show Notification</b> “Sent to Nexus”. Done: in any app, Share → <b>Share to Nexus</b>.</li></ol>
      <p class="note">Shares wait in your inbox (below, and in Nexus on your computer under ☰ → Inbox). Up to 60 an hour.</p></details>
    ${inbox.length ? `<div class="inbox">${inbox.map(i => `<div class="rt"><div><b>${esc(i.kind === 'link' ? '🔗 ' + (i.url || i.text) : i.kind === 'image' ? '🖼 Picture' : '📝 ' + i.text).slice(0, 120)}</b><small>${ago(Date.parse(i.created_at))}</small></div><button data-ibcopy="${i.id}">Copy</button><button data-ibdone="${i.id}">Done</button></div>`).join('')}</div>` : k ? '<div class="note">Your inbox is empty.</div>' : ''}
    <h4 style="margin-top:14px">HOME-SCREEN WIDGET</h4>
    ${k ? keyRow('widget', 'Widget key', 'Shows your streak, points, goals, challenge and next reminder on your home screen') : ''}
    <details class="how"><summary>Set up the widget</summary><ol>
      <li>Install <b>Scriptable</b> (free) from the App Store.</li>
      <li><a class="link" href="../widget/nexus-widget.js" target="_blank" rel="noopener">Open the widget script</a>, copy all of it, then in Scriptable tap <b>+</b>, paste, and name it <b>Nexus</b>.</li>
      <li>Long-press your home screen → <b>+</b> → <b>Scriptable</b> → small, medium or large. Tap the new widget: Script <b>Nexus</b>, Parameter = your widget key.</li>
      <li>Want a different look? Put a style after the key, with a space: <code>goals</code>, <code>streak</code> or <code>agenda</code>. It works on the lock screen too.</li></ol>
      <p class="note">The widget key only reads those few numbers, never your chats. Your computer fills them in while Nexus is open.</p></details></div>`;
}
async function loadShare() {
  const { data, error } = await sb.rpc('share_key_status');
  S.shareSt = error ? null : data || {};
  if (!error) { const { data: ib } = await sb.from('share_inbox').select('id,kind,text,url,created_at').is('handled_at', null).order('created_at', { ascending: false }).limit(10); S.inbox = ib || []; }
  if (S.tab === 'you') render(true);
}
$('v-you').addEventListener('click', async e => {
  const b = e.target.closest('[data-skmake],[data-skrm],[data-skcopy],[data-ibcopy],[data-ibdone]'); if (!b) return;
  e.stopPropagation();
  if (b.dataset.skmake) { if (S.shareSt?.[b.dataset.skmake] && !confirm('Make a new key? The old one stops working.')) return; const { data, error } = await sb.rpc('share_key_make', { p_kind: b.dataset.skmake }); if (error || !data?.ok) return toast(error?.message || 'Couldn’t make a key'); S.shareFresh = { ...(S.shareFresh || {}), [b.dataset.skmake]: data.key }; return loadShare(); }
  if (b.dataset.skrm) { if (!confirm('Remove this key? Anything using it stops working.')) return; await sb.rpc('share_key_remove', { p_kind: b.dataset.skrm }); if (S.shareFresh) delete S.shareFresh[b.dataset.skrm]; return loadShare(); }
  if (b.dataset.skcopy) { await navigator.clipboard?.writeText(S.shareFresh?.[b.dataset.skcopy] || ''); return toast('Copied'); }
  const it = (S.inbox || []).find(x => String(x.id) === (b.dataset.ibcopy || b.dataset.ibdone));
  if (b.dataset.ibcopy && it) { await navigator.clipboard?.writeText(it.url || it.text || ''); return toast('Copied'); }
  if (b.dataset.ibdone && it) { await sb.from('share_inbox').update({ handled_at: new Date().toISOString() }).eq('id', it.id); return loadShare(); }
}, true);
function voiceBlock() {   // 4.0.1: a dropdown instead of a long list
  const pref = voicePref(), lang = (navigator.language || 'en-US').slice(0, 2);
  const vs = ('speechSynthesis' in window ? speechSynthesis.getVoices() : []).filter(v => v.lang?.startsWith(lang))
    .sort((a, b) => (/(premium|enhanced)/i.test(b.name) ? 1 : 0) - (/(premium|enhanced)/i.test(a.name) ? 1 : 0) || a.name.localeCompare(b.name)).slice(0, 40);
  const cur = pref.mode === 'mac' ? 'mac|' : `phone|${pref.name}`;
  const opt = (val, label) => `<option value="${esc(val)}" ${val === cur ? 'selected' : ''}>${esc(label)}</option>`;
  return `<div class="v-row"><select id="vSel" aria-label="Read-aloud voice">${opt('mac|', S.status?.voice?.label ? `Your computer's voice (${S.status.voice.label})` : 'Your computer\'s voice')}
      ${vs.length ? `<optgroup label="This phone">${vs.map(v => opt('phone|' + v.name, v.name + (/(premium|enhanced)/i.test(v.name) ? ' ★' : ''))).join('')}</optgroup>` : ''}</select>
    <button class="hbtn" data-vtry2>▶ Try</button></div>
    <div class="note" style="margin-top:6px">${isIOS ? 'More natural iPhone voices: Settings → Accessibility → Spoken Content → Voices, download an Enhanced or Premium voice (★), then reopen N28C.' : 'Your computer\'s voice works anywhere your computer is online.'}</div>
    <label class="note replay-opt" style="display:flex;gap:8px;align-items:flex-start;margin-top:12px"><input type="checkbox" id="replaysOn" ${store.get('replays', true) !== false ? 'checked' : ''}> <span><b>Share anonymous usage replays.</b> Which screens and buttons you use and errors, so the Apoji Team can fix confusing parts. Never what you type, your chats or who you are.</span></label>`;
}
if ('speechSynthesis' in window) speechSynthesis.addEventListener?.('voiceschanged', () => { if (S.tab === 'you') render(); });
$('v-you').addEventListener('change', async e => {
  if (e.target.id === 'vSel') { const [mode, ...rest] = e.target.value.split('|'); store.set('voice', { mode, name: rest.join('|') }); toast('Voice saved'); return; }
  if (e.target.id === 'replaysOn') { store.set('replays', e.target.checked); toast(e.target.checked ? 'Usage replays on' : 'Usage replays off'); return; }   // 4.2.0
  const id = e.target.dataset.ren; if (!id) return;
  const r = S.status.routines.find(x => x.id === id); if (r) r.enabled = e.target.checked;
  const res = await request('routine_enable', { id, on: e.target.checked });
  toast(res.ok ? `${r?.name || 'Routine'} ${e.target.checked ? 'on' : 'off'}` : reqErr(res));
});
$('v-you').addEventListener('change', async e => { if (e.target.id !== 'clOn') return;
  const { data, error } = await sb.rpc('changelog_subscribe', { p_on: e.target.checked });
  if (error || !data?.success) { e.target.checked = !e.target.checked; return toast(error ? 'Release emails need the v2.7 Supabase SQL.' : 'Sign in first'); }
  S.clSub = e.target.checked; toast(S.clSub ? "You'll get an email each release" : 'Release emails off');
});
async function loadClSub() { const { data } = await sb.from('changelog_subscribers').select('user_id').eq('user_id', S.user.id).maybeSingle(); S.clSub = !!data; }
$('v-you').addEventListener('change', e => { if (e.target.id === 'picIn' && e.target.files[0]) uploadPic(e.target.files[0]); if (e.target.id === 'banIn' && e.target.files[0]) uploadBanner(e.target.files[0]); });
// 4.0.2: your own profile banner (GIFs stay animated)
async function uploadBanner(file) {
  try {
    if (file.size > 2e6) return toast('That image is over 2 MB.');
    toast('Uploading…');
    let blob = file;
    if (file.type !== 'image/gif') { const img = await createImageBitmap(file), w = Math.min(1200, img.width), h = Math.round(w * img.height / img.width), c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(img, 0, 0, w, h); blob = await new Promise(r => c.toBlob(r, 'image/webp', .86)) || file; }
    const ext = { 'image/gif': 'gif', 'image/webp': 'webp', 'image/png': 'png', 'image/jpeg': 'jpg' }[blob.type] || 'webp', path = `${S.user.id}/banner.${ext}`;
    const { error } = await sb.storage.from('avatars').upload(path, blob, { upsert: true, contentType: blob.type });
    if (error) return toast(error.message);
    const url = sb.storage.from('avatars').getPublicUrl(path).data.publicUrl + '?v=' + Date.now();
    const r = await sb.rpc('profile_style_set', { p_style: { banner: 'banner:custom', banner_url: url } });
    toast(r.error ? r.error.message : r.data?.ok ? '✓ Banner updated' : r.data?.error || 'That didn\'t work'); S.pfAt = 0; loadProfilePanel();
  } catch { toast("Couldn't read that image."); }
}
$('v-you').addEventListener('toggle', e => { const d = e.target.closest?.('[data-fbr]'); if (d) { S.fbOpen = S.fbOpen || new Set(); d.open ? S.fbOpen.add(+d.dataset.fbr) : S.fbOpen.delete(+d.dataset.fbr); } if (d?.open && d.classList.contains('unread')) { sb.rpc('feedback_mark_seen', { p_report: +d.dataset.fbr }); const r = (S.fb || []).find(x => x.id === +d.dataset.fbr); if (r) r.unread = false; d.classList.remove('unread'); } }, true);
$('v-you').onclick = async e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.id === 'picBtn') return $('picIn').click();
  if (b.id === 'acctBtn') return accountSheet();
  if (b.id === 'fbNew') return feedbackSheet();
  if (b.dataset.fbreply) { const t = await ask('Reply to the Apoji Team', { placeholder: 'More details, or a thank-you 🙂', ok: 'Send', multiline: true }); if (!t) return; const { error } = await sb.from('feedback_replies').insert({ report_id: +b.dataset.fbreply, body: t.slice(0, 4000), author_name: nick() }); if (error) return toast(error.message); await loadFeedback(); render(true); return; }
  if (b.dataset.vtry2 !== undefined) { const [mode, ...rest] = ($('vSel')?.value || 'mac|').split('|'); b.dataset.vtry = mode + '|' + rest.join('|'); }
  if (b.dataset.vset) { const [mode, name] = b.dataset.vset.split('|'); store.set('voice', { mode, name }); render(true); return; }
  if (b.dataset.vtry) { const [mode, name] = b.dataset.vtry.split('|'); unlockAudio(); stopSpeech(true); const sample = `Hi, I'm ${short(agentOf(S.agent).name)}. This is how I'll read your answers.`;
    if (mode === 'mac') { const prev = voicePref(); store.set('voice', { mode: 'mac', name: '' }); sayText(sample, () => {}); store.set('voice', prev); } else sayPhone(sample, () => {}, name); return; }
  if (b.dataset.run) { b.textContent = 'Starting…'; const r = await request('run_routine', { id: b.dataset.run }); toast(r.ok ? `Started ${r.started}. It'll show in Chats` : reqErr(r)); }
  // v3.1: ask the Apoji Team for Axiom, beta or something else (they answer in Apoji Admin)
  if (b.id === 'reqAccess') {
    sheet(`<h3>REQUEST ACCESS</h3><div class="note">Ask the Apoji Team. If they say yes, it turns on by itself.</div>
      <div style="display:grid;gap:8px;margin-top:10px"><button class="big" data-rk="axiom">🔺 Axiom</button><button class="big" data-rk="beta">🧪 Beta testing</button><button class="big" data-rk="other">✋ Something else</button></div>`, async ev => {
      const k = ev.target.closest('[data-rk]')?.dataset.rk; if (!k) return;
      closeSheet();
      const target = k === 'other' ? await ask('What do you want access to?', { placeholder: 'e.g. an early feature, more Axiom minutes', ok: 'Next' }) : '';
      if (k === 'other' && !target) return;
      const note = await ask('Why? (optional)', { placeholder: 'Helps them say yes', ok: 'Send', multiline: true });
      const { error } = await sb.from('access_requests').insert({ kind: k, target: (target || '').slice(0, 60), note: (note || '').slice(0, 1000), source: 'phone' });
      toast(error ? (/duplicate|unique/i.test(error.message) ? 'You already asked for that.' : /access_requests|schema/i.test(error.message) ? 'Requests aren\'t set up yet.' : error.message) : '✓ Sent to the Apoji Team');
    });
    return;
  }
  if (b.id === 'out') { await disablePush().catch(() => {}); await sb.auth.signOut(); localStorage.clear(); location.reload(); }
};

// ---------- v2.2: maintenance + announcements from the admin portal, account status, profile picture, feedback
const APP_VERSION = '3.0.1';
const EVERY = ['global', 'all', 'app', 'everything'], PHONE = ['phone', 'n28c', 'companion', 'mobile'], SPACES = ['spaces', 'shared_spaces', 'sharedspaces', 'shared spaces'];
async function loadNotices(first) {
  if (!S.user) return;
  const [m, a, bc] = await Promise.all([
    sb.from('maintenance_config').select('*'),
    sb.from('announcements').select('*').eq('active', true).order('created_at', { ascending: false }).limit(6),
    sb.from('broadcasts').select('*').order('send_at', { ascending: false }).limit(10)]);   // v2.3 (no table yet: error, ignored); 3.10 adds to_user
  S.maint = (m.data || []).filter(x => x.enabled === true || x.enabled === 'true' || x.enabled?.enabled === true)
    .map(x => ({ scope: String(x.scope).toLowerCase(), message: x.message || '', endsAt: x.ends_at || null, adminBypass: x.admin_bypass !== false, type: Array.isArray(x.types) ? x.types[0] : 'update' }));
  S.ann = (a.data || []).filter(x => !Array.isArray(x.apps) || x.apps.includes('phone')).sort((x, y) => (y.pinned ? 1 : 0) - (x.pinned ? 1 : 0)).slice(0, 3);   // 4.0.3: only ones meant for N28C, pinned first
  S.bc = bc.error ? (S.bc || []) : (bc.data || []);
  if (first) {
    const [lv, lg, pr, ow] = await Promise.all([sb.rpc('get_my_admin_level'), sb.rpc('log_activity', { p_source: 'phone', p_version: APP_VERSION }), sb.from('profiles').select('avatar_url,nickname,username').eq('id', S.user.id).maybeSingle(), sb.rpc('app_owner_ids')]);
    S.admin = !!lv.data; S.mod = lg.data?.moderation || null; S.me = pr.data || {}; S.owners = Array.isArray(ow.data) ? ow.data : [];
  }
  paintNotices();
}
const until = endsAt => { if (!endsAt) return ''; const min = Math.round((new Date(endsAt) - Date.now()) / 60e3); return min <= 0 ? ' Back any minute.' : min < 60 ? ` Back in ~${min} min.` : ` Back in ~${Math.round(min / 60)} h.`; };
// What's down that matters here: everything, N28C, your Mac app (your phone's asks run there), Shared Spaces, the agent you picked
function relevant() {
  return (S.maint || []).filter(m => !(S.admin && m.adminBypass)).map(m => {
    const sc = m.scope, ag = agentOf(S.agent);
    const what = EVERY.includes(sc) ? 'Nexus' : PHONE.includes(sc) ? 'N28C' : ['desktop', 'mac'].includes(sc) ? `Nexus on your ${whichComputer()}` : ['websearch', 'web search', 'web-search', 'search'].includes(sc) ? 'Web search' : SPACES.includes(sc) ? 'Shared Spaces' : sc === ag.id ? short(ag.name) : (S.status?.agents || []).some(x => x.id === sc) ? '@' + sc : '@' + sc + ' (feature)';
    const blocks = EVERY.includes(sc) || PHONE.includes(sc) || ['desktop', 'mac'].includes(sc) || sc === ag.id;
    return { ...m, what, blocks, text: `${m.type === 'emergency' ? '🚨' : m.type === 'outage' ? '⚠️' : '🛠'} ${what} ${blocks || SPACES.includes(sc) ? 'is down' : 'is off'} for maintenance${m.message ? ': ' + m.message.trim().replace(/([^.!?…])$/, '$1.') : '.'}${until(m.endsAt)}` };
  });
}
function modText() {
  const m = S.mod; if (!m) return '';
  if (m.status === 'suspended' && m.suspended_until && new Date(m.suspended_until) < Date.now()) return '';
  return `Your Nexus account is ${m.status}${m.suspended_until ? ' until ' + new Date(m.suspended_until).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : ''}${m.reason ? ': ' + m.reason : ''}.`;
}
function phoneBlocked() { const mt = modText(); if (mt) return mt; const b = relevant().find(x => x.blocks); return b ? b.text : ''; }
function paintNotices() {
  const dismissed = store.get('annDismissed', []);
  const items = [...(modText() ? [{ cls: 'bad', text: '⛔ ' + modText(), id: '' }] : []), ...relevant().map(m => ({ cls: 'warn', text: m.text, id: '' })),
    ...(S.ann || []).filter(a => a.pinned || !dismissed.includes(a.id)).map(a => ({ cls: 'ann-' + (['info', 'success', 'warning', 'critical', 'celebrate'].includes(a.style) ? a.style : 'info'), title: a.title || '', text: (a.title ? '' : '📣 ') + a.message, id: a.pinned ? '' : a.id, url: /^https:\/\//.test(a.link_url || '') ? a.link_url : '', label: a.link_label || '' })),
    ...liveBroadcasts().filter(b => !dismissed.includes('bc-' + b.id)).map(b => ({ cls: 'bc', text: `📡 ${b.title}${b.body ? ' · ' + b.body : ''}`, id: 'bc-' + b.id, url: b.url }))];
  $('notices').innerHTML = items.map(n => `<div class="notice ${n.cls}"><span>${n.title ? `<b>${esc(n.title)}</b> ` : ''}${esc(n.text)}${n.url ? ` <a href="${esc(n.url)}" target="_blank" rel="noopener">${esc(n.label || 'Open')}</a>` : ''}</span>${n.id ? `<button data-dismiss="${esc(n.id)}" aria-label="Dismiss">×</button>` : ''}</div>`).join('');
}
// v2.3: broadcasts from the Apoji Team that are live for this phone (Supabase already hides beta/admin ones you can't see)
function liveBroadcasts() {
  const cmp = (x, y) => String(x || '').localeCompare(String(y || ''), undefined, { numeric: true }), now = Date.now();
  return (S.bc || []).filter(b => !b.cancelled && new Date(b.send_at) <= now && new Date(b.expires_at) > now && b.phone !== false && (b.audience !== 'admins' || S.admin) && (b.audience !== 'user' || b.to_user === S.user?.id)
    && (b.audience !== 'outdated' || (b.max_version && cmp(APP_VERSION, b.max_version) < 0)))
    .map(b => ({ id: b.id, title: b.title, body: b.body || '', url: /^https:\/\//.test(b.url || '') ? b.url : '' }));
}
$('notices').onclick = e => { const b = e.target.closest('[data-dismiss]'); if (!b) return; store.set('annDismissed', [...store.get('annDismissed', []), +b.dataset.dismiss || b.dataset.dismiss].slice(-30)); paintNotices(); };
function meBlock() {
  const me = S.me || {}, pic = /^https:\/\//.test(me.avatar_url || '') ? me.avatar_url.replace(/["'()\\]/g, '') : '';
  const owner = (S.owners || []).includes(S.user?.id);     // v3.4: the Owner's picture wears a crown
  return `<div class="panel"><div class="me-row"><div class="pic" style="${pic ? `background-image:url('${pic}');color:transparent` : ''}">${esc((me.nickname || me.username || S.user?.email || '?')[0].toUpperCase())}${owner ? '<i class="pic-crown" title="Owner">👑</i>' : ''}</div>
    <div style="flex:1"><b>${esc(me.nickname || me.username || nick())}</b>${owner ? ' <span class="owner-tag">👑 OWNER</span>' : ''}<span class="note">Your picture shows on your Mac and to the Apoji Team.</span>
    <div class="row2" style="margin-top:6px;gap:6px"><button class="hbtn" id="picBtn">${pic ? 'Change picture' : 'Add a picture'}</button><button class="hbtn" id="acctBtn">Edit account</button></div><input type="file" id="picIn" accept="image/*" hidden></div></div></div>`;
}
// v2.9: edit your account from your phone: name, username, picture, email, password, delete
function accountSheet() {
  const me = S.me || {}, pic = !!me.avatar_url;
  sheet(`<h3>YOUR ACCOUNT</h3>
    <button class="opt" data-ac="nick">✎ <b>Name</b><small>${esc(me.nickname || 'Not set')}</small></button>
    <button class="opt" data-ac="user">@ <b>Username</b><small>${esc(me.username || 'Not set')}</small></button>
    <button class="opt" data-ac="pic">🖼 <b>${pic ? 'Change picture' : 'Add a picture'}</b></button>
    ${pic ? '<button class="opt" data-ac="nopic">⊘ <b>Remove picture</b></button>' : ''}
    <button class="opt" data-ac="email">✉ <b>Email</b><small>${esc(S.user?.email || '')}</small></button>
    <button class="opt" data-ac="pass">🔑 <b>Change password</b></button>
    <button class="opt danger" data-ac="del">🗑 <b>Delete my account</b></button>`, async e => {
    const b = e.target.closest('[data-ac]'); if (!b) return;
    const a = b.dataset.ac; closeSheet();
    if (a === 'pic') return $('picIn').click();
    if (a === 'nick') {
      const v = await ask('Your name', { value: me.nickname || '', placeholder: 'What Nexus calls you' }); if (!v) return;
      const { error } = await sb.from('profiles').update({ nickname: v.slice(0, 40) }).eq('id', S.user.id);
      if (error) return toast(error.message); S.me = { ...me, nickname: v.slice(0, 40) }; store.set('nick', v.slice(0, 24)); toast('✓ Name saved'); return render(true);
    }
    if (a === 'user') {
      const v = await ask('Username', { value: me.username || '', placeholder: '3–24 letters, numbers, _ . -' }); if (!v) return;
      if (!/^[A-Za-z0-9_.-]{3,24}$/.test(v)) return toast('Usernames are 3–24 characters: letters, numbers, _ . -');
      const { error } = await sb.from('profiles').update({ username: v }).eq('id', S.user.id);
      if (error) return toast(/duplicate|unique|409/i.test(error.message) ? 'That username is taken.' : error.message);
      S.me = { ...me, username: v }; toast('✓ Username saved'); return render(true);
    }
    if (a === 'nopic') { const { error } = await sb.from('profiles').update({ avatar_url: null }).eq('id', S.user.id); if (error) return toast(error.message); S.me = { ...me, avatar_url: null }; toast('Picture removed'); return render(true); }
    if (a === 'email') {
      const v = await ask('New email', { value: S.user?.email || '', ok: 'Send confirmation' }); if (!v || v === S.user?.email) return;
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return toast("That doesn't look like an email address.");
      const { error } = await sb.auth.updateUser({ email: v });
      return toast(error ? error.message : `Check ${v} (and your current inbox) for a confirmation link. The change happens once you confirm.`);
    }
    if (a === 'pass') {
      return sheet(`<h3>CHANGE PASSWORD</h3><input class="field" id="pw1" type="password" autocomplete="new-password" placeholder="New password (8+ characters)"><input class="field" id="pw2" type="password" autocomplete="new-password" placeholder="Type it again" style="margin-top:8px">
        <div class="row2" style="margin-top:12px"><button class="big ghost" data-pw="reset">Email me a reset link</button><button class="big" data-pw="save">Save</button></div>`, async ev => {
        const x = ev.target.closest('[data-pw]'); if (!x) return;
        if (x.dataset.pw === 'reset') { const { error } = await sb.auth.resetPasswordForEmail(S.user.email, { redirectTo: location.origin + location.pathname }); closeSheet(); return toast(error ? error.message : `Reset link sent to ${S.user.email}`); }
        const p1 = $('pw1').value, p2 = $('pw2').value;
        if (p1.length < 8) return toast('Use at least 8 characters.'); if (p1 !== p2) return toast("The two passwords don't match.");
        x.disabled = true; const { error } = await sb.auth.updateUser({ password: p1 }); x.disabled = false;
        if (error) return toast(/reauth|recent/i.test(error.message) ? 'For safety, use "Email me a reset link" instead.' : error.message);
        closeSheet(); toast('✓ Password changed');
      });
    }
    if (a === 'del') {
      const v = await ask('Type DELETE to delete your Nexus account, chats synced to it, Shared Space posts and your picture. This can\'t be undone.', { placeholder: 'DELETE', ok: 'Delete forever' });
      if (v !== 'DELETE') return v && toast('Not deleted. Type DELETE exactly.');
      try { const { data: files } = await sb.storage.from('avatars').list(S.user.id); if (files?.length) await sb.storage.from('avatars').remove(files.map(f => `${S.user.id}/${f.name}`)); } catch {}
      const { data, error } = await sb.rpc('delete_my_account', { p_confirm: 'DELETE' });
      if (error || !data?.success) return toast(error ? (/delete_my_account/.test(error.message) ? 'Deleting accounts needs the v2.9 Supabase SQL.' : error.message) : data?.error === 'admin' ? 'Admin accounts can only be deleted by the Nexus owner.' : 'Not deleted.');
      await sb.auth.signOut().catch(() => {}); localStorage.clear(); location.reload();
    }
  });
}
async function uploadPic(file) {
  try {
    toast('Uploading…');
    const img = await createImageBitmap(file), s = Math.min(img.width, img.height), c = document.createElement('canvas'); c.width = c.height = 256;
    c.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 256, 256);
    const blob = await new Promise(r => c.toBlob(r, 'image/webp', .88)) || await new Promise(r => c.toBlob(r, 'image/png'));
    const path = `${S.user.id}/avatar.${blob.type === 'image/webp' ? 'webp' : 'png'}`;
    const { error } = await sb.storage.from('avatars').upload(path, blob, { upsert: true, contentType: blob.type });
    if (error) return toast(/bucket/i.test(error.message) ? 'Profile pictures need the v2.2 SQL.' : error.message);
    const url = sb.storage.from('avatars').getPublicUrl(path).data.publicUrl + '?v=' + Date.now();
    await sb.from('profiles').update({ avatar_url: url }).eq('id', S.user.id);
    S.me = { ...(S.me || {}), avatar_url: url }; toast('✓ Picture updated'); S.pfAt = 0; render(true); loadProfilePanel();
  } catch { toast("Couldn't read that image."); }
}
// Feedback straight to the Apoji Team (the admin portal's inbox); their replies show here
async function loadFeedback(notifyNew) {
  if (!S.user) return;
  const { data, error } = await sb.from('feedback_reports').select('id,kind,title,body,status,created_at,reply_at,user_seen_at').eq('user_id', S.user.id).order('updated_at', { ascending: false }).limit(20);
  if (error) { S.fb = null; return; }
  const ids = data.map(r => r.id);
  const { data: rep } = ids.length ? await sb.from('feedback_replies').select('id,report_id,author_name,is_staff,body,created_at').in('report_id', ids).order('id') : { data: [] };
  const before = new Set((S.fb || []).filter(r => r.unread).map(r => r.id));
  S.fb = data.map(r => ({ ...r, replies: (rep || []).filter(x => x.report_id === r.id), unread: !!r.reply_at && (!r.user_seen_at || r.reply_at > r.user_seen_at) }));
  if (notifyNew && S.fb.some(r => r.unread && !before.has(r.id))) toast('📮 The Apoji Team replied (You tab)');
  if (S.tab === 'you') render(true);
}
function feedbackBlock() {
  const ST = { new: 'SENT', triaged: 'SEEN', working: 'WORKING ON IT', fixed: 'FIXED', wontfix: "WON'T FIX", closed: 'CLOSED' };
  if (S.fb === null) return '';
  return `<div class="panel"><h4>FEEDBACK<span>${(S.fb || []).filter(r => r.unread).length ? (S.fb || []).filter(r => r.unread).length + ' new' : ''}</span></h4>
    ${(S.fb || []).map(r => `<details class="fbr ${r.unread ? 'unread' : ''}" data-fbr="${r.id}" ${S.fbOpen?.has(r.id) ? 'open' : ''}><summary><span class="st ${r.status}">${ST[r.status] || r.status}</span><b>${esc(r.title)}</b></summary>
      <div class="fbmsg">${esc(r.body)}</div>${r.replies.map(x => `<div class="fbmsg ${x.is_staff ? 'staff' : ''}"><small>${x.is_staff ? '🛡 ' + esc(x.author_name || 'Apoji Team') : 'You'} · ${ago(new Date(x.created_at).getTime())}</small>${esc(x.body)}</div>`).join('')}
      <button class="hbtn" data-fbreply="${r.id}" style="margin-top:6px">Reply</button></details>`).join('') || '<div class="note">Found a bug or have an idea? Send it straight to the people who make Nexus.</div>'}
    <button class="big" id="fbNew">✉ Send feedback</button></div>`;
}
function feedbackSheet() {
  let pics = [];
  sheet(`<h3>SEND FEEDBACK</h3><div class="chips" id="fbK">${[['bug', '🐞 Something’s broken'], ['feature', '✨ Feature idea'], ['feedback', '💬 Feedback']].map(([k, l], i) => `<button data-k="${k}" class="${i ? '' : 'on'}">${l}</button>`).join('')}</div>
    <textarea class="field" id="fbT" rows="5" placeholder="What happened, or what would you love to see?" style="margin-top:10px"></textarea>
    <div class="row2" style="margin-top:8px;align-items:center"><button class="big ghost" id="fbPic" style="margin:0">📎 Add screenshots</button><span class="note" id="fbPicN" style="margin:0">Up to 4</span><input type="file" id="fbPicF" accept="image/*" multiple hidden></div>
    <button class="big" id="fbGo" style="margin-top:12px">Send to the Apoji Team</button><div class="note">They can reply, and you'll see it in the You tab. Includes your app version, nothing else.</div>`, async e => {
    const k = e.target.closest('[data-k]'); if (k) { $('fbK').querySelectorAll('button').forEach(b => b.classList.toggle('on', b === k)); return; }
    if (e.target.id === 'fbPic') { const f = $('fbPicF'); f.onchange = () => { pics = [...f.files].filter(x => x.type.startsWith('image/') && x.size < 6e6).slice(0, 4); $('fbPicN').textContent = pics.length ? `${pics.length} ready` : 'Up to 4'; }; return f.click(); }
    if (e.target.id !== 'fbGo') return;
    const body = $('fbT').value.trim(); if (body.length < 4) return toast('Tell us a bit more.');
    const kind = $('fbK').querySelector('.on').dataset.k;
    const { data: rep, error } = await sb.from('feedback_reports').insert({ user_id: S.user.id, email: S.user.email || '', username: nick(), kind, title: body.split('\n')[0].slice(0, 150), body: body.slice(0, 8000), app_version: 'N28C ' + APP_VERSION, source: 'phone', info: `N28C ${APP_VERSION} · ${navigator.userAgent.slice(0, 200)}` }).select('id').single();
    if (error) return toast(/feedback_reports|does not exist/.test(error.message) ? 'Feedback needs the v2.2 SQL.' : error.message);
    // 3.8: screenshots → private storage (only you and the Apoji Team can see them)
    if (pics.length && rep?.id) { const paths = []; for (const [i, f] of pics.entries()) { const path = `${S.user.id}/${rep.id}-${Date.now()}-${i}.${(f.type.split('/')[1] || 'png').replace('jpeg', 'jpg')}`; const up = await sb.storage.from('feedback-files').upload(path, f, { contentType: f.type }); if (!up.error) paths.push(path); } if (paths.length) await sb.from('feedback_reports').update({ attachments: paths }).eq('id', rep.id); }
    closeSheet(); toast('✓ Sent. Thanks!'); await loadFeedback(); render(true);
  });
  setTimeout(() => $('fbT')?.focus(), 50);
}
function newPasswordSheet() {
  sheet(`<h3>PICK A NEW PASSWORD</h3><div class="note">You signed in with a temporary password from the Apoji Team. Choose your own now.</div>
    <input class="field" id="npA" type="password" placeholder="New password (8+ characters)" autocomplete="new-password" style="margin-top:10px"><input class="field" id="npB" type="password" placeholder="Repeat it" autocomplete="new-password" style="margin-top:8px">
    <button class="big" id="npGo" style="margin-top:12px">Save</button>`, async e => {
    if (e.target.id !== 'npGo') return;
    const a = $('npA').value, b = $('npB').value;
    if (a.length < 8) return toast('Use at least 8 characters.'); if (a !== b) return toast("Those don't match.");
    const { error } = await sb.auth.updateUser({ password: a, data: { must_change_password: false } });
    if (error) return toast(error.message); closeSheet(); toast('✓ New password saved');
  });
}
function reportSheet(kind, id, label) {
  sheet(`<h3>REPORT</h3><div class="note">Tell the Apoji Team what's wrong. They'll take a look; the person isn't told who reported it.</div>
    <div class="chips" id="rpR" style="margin-top:10px">${[['spam', 'Spam'], ['harassment', 'Harassment'], ['inappropriate', 'Inappropriate'], ['cheating', 'Cheating'], ['other', 'Other']].map(([k, l], i) => `<button data-r="${k}" class="${i ? '' : 'on'}">${l}</button>`).join('')}</div>
    <input class="field" id="rpD" placeholder="Details (optional)" style="margin-top:10px"><button class="big" id="rpGo" style="margin-top:12px">Report</button>`, async e => {
    const r = e.target.closest('[data-r]'); if (r) { $('rpR').querySelectorAll('button').forEach(b => b.classList.toggle('on', b === r)); return; }
    if (e.target.id !== 'rpGo') return;
    const { error } = await sb.from('content_reports').insert({ reporter: S.user.id, kind, target_id: String(id), target_label: String(label || '').slice(0, 200), reason: $('rpR').querySelector('.on').dataset.r, details: $('rpD').value.trim().slice(0, 1000) });
    closeSheet(); toast(error ? (/duplicate|23505/.test(error.message) ? 'You already reported this. Thanks!' : error.message) : '✓ Reported. Thanks!');
  });
}

// ---------- sign in, notifications from the service worker, links (#chat=…, #space=…), share sheet (Android)
function signInView(msg = '') {
  $('tabs').hidden = true; $('composer').classList.remove('on');
  document.querySelectorAll('.view').forEach(v => v.classList.toggle('on', v.id === 'v-login'));
  $('v-login').innerHTML = `<form class="login" id="f"><img src="icon-192.png" alt=""><h1>N28C</h1><p>Nexus '28 on your phone. Sign in with the same Nexus account as on your Mac, then turn on <b>Connect N28C to this Mac</b> in the Mac app (Settings → Phone).</p>
    <input id="em" type="email" autocomplete="username" placeholder="Email" required><input id="pw" type="password" autocomplete="current-password" placeholder="Password" required>
    <button class="big" style="margin:0">Sign in</button><div class="err" id="er">${esc(msg)}</div></form>`;
  $('f').onsubmit = async e => {
    e.preventDefault(); $('er').textContent = '';
    const { error } = await sb.auth.signInWithPassword({ email: $('em').value.trim(), password: $('pw').value });
    if (error) $('er').textContent = error.message; else start();
  };
}
function route(hash) {
  const h = String(hash || '').replace(/^.*#/, '');
  if (!h || !S.user) return;
  const [k, v] = h.split('=');
  if (k === 'chat' && v) { const c = S.chats?.list.find(x => x.id === v); openChat(c || { id: v, title: 'Chat' }); }
  else if (k === 'chat') setTab('chat');
  else if (k === 'space' && v) openSpace(v);
  else if (['study', 'you', 'mac', 'chats'].includes(k)) setTab(k);
  else if (k === 'goals' || k === 'reminders') { setTab('you'); setTimeout(() => document.getElementById(k === 'goals' ? 'plan' : 'reminders')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 300); }   // 4.0 (the iPhone widget links here)
  history.replaceState(null, '', location.pathname);
}
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
  navigator.serviceWorker.addEventListener('message', e => { if (e.data?.type === 'push') refresh(); if (e.data?.type === 'open') route(e.data.url); });
}
function shareIn() {
  const p = new URLSearchParams(location.search);
  const text = [p.get('share_title'), p.get('share_text')].filter(Boolean).join('\n'), url = p.get('share_url') || (p.get('share_text') || '').match(/https?:\/\/\S+/)?.[0] || '';
  if (!text && !url) return false;
  S.sendDraft = { text: text.replace(url, '').trim(), url, photo: null };
  history.replaceState(null, '', location.pathname);
  return true;
}
let timer = null, seenTimer = null;
async function start() {
  const { data } = await sb.auth.getSession();
  S.user = data.session?.user || null;
  if (!S.user) return signInView();
  $('tabs').hidden = false;
  if (!S.study) { const c = store.get('studyCache', null); if (c?.cards) S.study = applyQueued(c); }
  paintOffline(); setTimeout(flushReviews, 4000);
  const shared = shareIn();
  setTab(shared ? 'mac' : S.tab);
  await refresh();
  route(location.hash);
  clearInterval(timer); timer = setInterval(() => { if (!S.rt || ++tick % 3 === 0 || S.live || S.pendingReq.size) refresh(); }, 3000);
  realtime();
  clearInterval(seenTimer); seen(); seenTimer = setInterval(seen, 30000);
  loadNotices(true); setInterval(loadNotices, 60000); loadFeedback(); loadClSub().catch(() => {});
  // 3.8: "active on" for Apoji Admin, and a temporary password from the Apoji Team must be replaced
  const pingP = () => { if (!document.hidden) sb.rpc('presence_ping', { p_surface: 'phone', p_version: 'N28C ' + APP_VERSION }).then(() => {}, () => {}); }; pingP(); setInterval(pingP, 120e3);
  if (S.user.user_metadata?.must_change_password) setTimeout(newPasswordSheet, 900);
  // 4.2.0 anonymous session replays (You → Usage replays turns them off). No account id is sent.
  if (window.NexusReplay) window.NexusReplay.start({ app: 'phone', version: APP_VERSION, device: window.NexusReplay.deviceId(() => store.get('replayDevice', ''), d => store.set('replayDevice', d)), enabled: () => store.get('replays', true) !== false,
    screen: () => S.tab + (document.querySelector('.sheet.on, .sheet:not([hidden]) .opt') ? ':sheet' : ''), variants: () => ({}),
    send: p => fetch(SUPABASE_URL + '/rest/v1/rpc/replay_save', { method: 'POST', keepalive: true, headers: { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + SUPABASE_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_app: 'phone', p_version: String(APP_VERSION), p_device: p.device, p_variants: p.variants, p_screen: p.screen, p_events: p.events, p_started: p.started }) }).catch(() => {}) });
  loadSync(['direct']); setInterval(() => { if (!document.hidden) { if (S.direct.url) probeDirect(); else loadSync(['direct']); } }, 30000);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.user) { refresh(); seen(); loadSync(['direct']).then(() => probeDirect()); } });
start();

// ---------- 3.7: Mac or PC. The app's wording follows the computer you're using: "your PC" when that's a Windows PC.
(() => {
  const RULES = [[/\b(your|the|my|Your|The|My|on|Send to|that) Mac\b/g, '$1 PC'], [/\bMac's\b/g, "PC's"], [/\bMac voice\b/g, 'PC voice'], [/\bMac clipboard\b/g, 'PC clipboard'], [/^Mac$/, 'PC'], [/\bNexus for Mac\b/g, 'Nexus for PC']];
  const fix = root => {
    if (whichComputer() !== 'PC') return;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n;
    while ((n = w.nextNode())) { if (!/Mac/.test(n.nodeValue) || n.parentElement?.closest('textarea,input,.msg,.cliptext,code,pre,.chat-item')) continue; let v = n.nodeValue; for (const [re, to] of RULES) v = v.replace(re, to); if (v !== n.nodeValue) n.nodeValue = v; }
    document.querySelectorAll('[title*="Mac"],[placeholder*="Mac"]').forEach(el => { for (const a of ['title', 'placeholder']) { const v = el.getAttribute(a); if (v && /Mac/.test(v)) { let x = v; for (const [re, to] of RULES) x = x.replace(re, to); if (x !== v) el.setAttribute(a, x); } } });
  };
  let t = null;
  new MutationObserver(() => { clearTimeout(t); t = setTimeout(() => fix(document.body), 30); }).observe(document.body, { childList: true, subtree: true, characterData: true });
  setTimeout(() => fix(document.body), 500);
})();
