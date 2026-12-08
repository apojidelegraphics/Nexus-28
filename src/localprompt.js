// 4.8.5 Lean prompt for models on this computer (LM Studio, Ollama, llama.cpp, the home server).
// The full Nexus prompt is ~4,000 characters of instructions plus ~17,000 characters of tool definitions, and a local
// model has to read all of it before it writes a word (that's the long wait in LM Studio). When the agent's model is
// local, Nexus sends this instead:
//   • the agent's personality in a couple of sentences (not the whole persona prompt), today's date, your name and rules
//   • no crew list, no widget catalog
//   • only the few tools this message actually needs (up to MAX_TOOLS), picked by what you asked
// Settings → Providers → "Shorter prompt for local models" turns it off.
'use strict';

const MAX_TOOLS = 6;
const LOCAL = new Set(['lmstudio', 'ollama', 'llamacpp', 'home']);   // Apple's model already has no tools; Hermes brings its own prompt
const isLocalRoute = (route, prov = {}) => !!route && (LOCAL.has(route.provider) || (!!prov.local && prov.kind === 'openai' && !prov.agentHost));

// The persona in brief: its first two sentences, at most ~360 characters
function brief(persona) {
  const p = String(persona?.prompt || '').replace(/\s+/g, ' ').trim();
  const two = (p.match(/[^.!?]+[.!?]+/g) || [p]).slice(0, 2).join(' ').trim();
  const name = persona?.name || 'a Nexus agent';
  return (two ? two.slice(0, 360) : `You are ${name}, a helpful assistant in the Nexus '28 app.`) + (two.length > 360 ? '…' : '');
}

// Words in the message → which tools are worth sending (always small)
const PICKS = [
  [/\b(search|look up|latest|news|today|current|price|who is|what is|weather)\b/i, ['web_search', 'fetch_url', 'weather']],
  [/https?:\/\//i, ['fetch_url']],
  [/\b(calendar|meeting|event|schedule|appointment)\b/i, ['calendar_events', 'calendar_create_event']],
  [/\b(remind|reminder|to-?do)\b/i, ['reminders_list', 'reminders_create']],
  [/\b(open|launch|start)\b/i, ['open_app', 'open_url']],
  [/\b(file|folder|document|pdf)\b/i, ['find_files', 'read_file']],
  [/\b(volume|mute|louder|quieter)\b/i, ['set_volume']],
  [/\b(dark mode|light mode)\b/i, ['dark_mode']],
  [/\b(music|song|play|pause|skip)\b/i, ['media_control', 'media_now_playing']],
  [/\b(timer)\b/i, ['set_timer']],
  [/\b(clipboard|copy)\b/i, ['copy_to_clipboard', 'clipboard_history']],
  [/\b(screen|this window|what am i looking at)\b/i, ['look_at_screen']],
  [/\b(obsidian|vault|my notes?)\b/i, ['obsidian_search', 'obsidian_read', 'obsidian_write']],
  [/\b(hermes)\b/i, ['ask_hermes']],
  [/\b(earlier chat|last time|we talked|past chat)\b/i, ['search_chats', 'read_chat']]
];
function pickTools(tools, text, { max = MAX_TOOLS } = {}) {
  const t = String(text || '');
  const want = [];
  for (const [re, names] of PICKS) if (re.test(t)) for (const n of names) if (!want.includes(n)) want.push(n);
  const byName = new Map(tools.map(x => [x.name, x]));
  const out = want.map(n => byName.get(n)).filter(Boolean);
  // connector tools named in the message ("in Notion…") come next
  for (const x of tools) { if (out.length >= max) break; const conn = x.name.split('__')[0]; if (x.name.includes('__') && conn.length > 2 && t.toLowerCase().includes(conn.toLowerCase()) && !out.includes(x)) out.push(x); }
  return out.slice(0, max);
}

const LEAN_AGENT = '\n\nYou can use the tools listed for this turn when they help. Ask before anything that can\'t be undone (the app also asks the user). Only report what a tool actually returned.';
const LEAN_CHAT = '\n\nAnswer from what you know. Be clear and direct.';

// The whole system prompt for a local model
function leanSystem(persona, { tools = [], nickname = '', now = new Date(), voice = false, rules = [], win = false } = {}) {
  let s = brief(persona);
  s += tools.length ? LEAN_AGENT : LEAN_CHAT;
  s += `\nToday is ${now.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}, ${now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}.`;
  if (win) s += ' You are running on a Windows PC.';
  if (nickname) s += ` The user's name is ${String(nickname).slice(0, 40)}.`;
  const r = (rules || []).map(x => String(x || '').trim()).filter(Boolean).slice(0, 8);
  if (r.length) s += '\nThe user\'s rules: ' + r.map(x => x.slice(0, 140)).join(' · ');
  if (voice) s += '\nYour reply is read out loud: short, plain sentences, no markdown.';
  return s;
}

module.exports = { MAX_TOOLS, isLocalRoute, brief, pickTools, leanSystem };
