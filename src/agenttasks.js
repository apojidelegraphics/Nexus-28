// 4.4.3 Agent Tasks, several at once, kept by the main process (so they run whether or not a window is open, and carry
// on after Nexus restarts). Each task is only a plan with times: who, how long, when it started, how long it really
// runs (a bit less than asked, like a real background job), and whether it fails. The Agent Tasks window draws the
// code stream from that plan (renderer/agenttask.js), so nothing is sent to any model and nothing goes into a chat.
//   new AgentTasks({ file, onChange(list), onEnd(task) })
//   .start({ ms, label, agent: { id, name, color, gradient }, source }) → task  ·  .stop(id)  ·  .dismiss(id)  ·  .clear()
//   .list() → tasks with a live status · statusOf(task, now) → { k: run|verify|ok|fail|stop, p, endsAt }
'use strict';
const fs = require('fs');
const MAX_RUNNING = 8, KEEP_DONE = 20, MAX_MS = 24 * 3600e3;

// Axiom's tasks never succeed: they break off part-way or fail while verifying (as in 3.3)
function plan(agentId, rnd = Math.random) {
  if (agentId !== 'axiom' && agentId !== 'apex') return { fail: null };
  return rnd() < 0.5 ? { fail: 'mid', failAt: 0.55 + rnd() * 0.4 } : { fail: 'verify' };
}
function statusOf(t, now = Date.now()) {
  if (t.stoppedAt) return { k: 'stop', p: Math.min(100, (t.stoppedAt - t.at) / t.eff * 100), endsAt: t.stoppedAt };
  const el = now - t.at, p = Math.min(100, el / t.eff * 100);
  if (t.fail === 'mid' && el >= t.eff * t.failAt) return { k: 'fail', p: t.failAt * 100, endsAt: t.at + t.eff * t.failAt };
  if (el < t.eff) return { k: 'run', p, endsAt: t.at + t.eff + t.verifyMs };
  if (el < t.eff + t.verifyMs) return { k: 'verify', p: 100, endsAt: t.at + t.eff + t.verifyMs };
  return { k: t.fail ? 'fail' : 'ok', p: 100, endsAt: t.at + t.eff + t.verifyMs };
}
// 4.4.4: each agent works at its own pace: how much of the time asked for it really takes (Flash is quick and finishes
// way early, Lyte is in the middle, Neodela is slow and thorough and almost never finishes early). [least, most]
const PACE = { flash: [0.2, 0.45], lyte: [0.5, 0.75], neodela: [0.88, 1], paragon: [0.65, 0.9], solis: [0.45, 0.95], axiom: [0.7, 1], apex: [0.7, 1] };
const paceOf = id => PACE[id] || [0.5, 1];
const endTime = t => t.fail === 'mid' ? t.at + t.eff * t.failAt : t.at + t.eff + t.verifyMs;
const label = ms => { const s = Math.round(ms / 1000); return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map(n => String(n).padStart(2, '0')).join(':'); };

class AgentTasks {
  constructor({ file, onChange = () => {}, onEnd = () => {}, now = () => Date.now(), rnd = Math.random } = {}) {
    this.file = file; this.onChange = onChange; this.onEnd = onEnd; this.now = now; this.rnd = rnd; this.timers = new Map();
    this.tasks = [];
    try { this.tasks = (JSON.parse(fs.readFileSync(file, 'utf8')).tasks || []).filter(t => t && t.id && t.at && t.eff); } catch { /* first run */ }
    // ended while Nexus was closed: mark them (no notifications for those, the window says so)
    for (const t of this.tasks) if (!t.endedAt && !t.stoppedAt && endTime(t) <= this.now()) { t.endedAt = endTime(t); t.whileClosed = true; }
    for (const t of this.tasks) this.arm(t);
    this.save();
  }
  save() { try { fs.writeFileSync(this.file, JSON.stringify({ tasks: this.tasks.slice(-60) })); } catch { /* read-only disk: still runs this time */ } }
  running() { return this.tasks.filter(t => !t.endedAt && !t.stoppedAt); }
  list() { const now = this.now(); return this.tasks.filter(t => !t.dismissed).map(t => ({ ...t, status: statusOf(t, now) })); }
  arm(t) {
    clearTimeout(this.timers.get(t.id)); if (t.endedAt || t.stoppedAt) return;
    const wait = Math.max(0, endTime(t) - this.now());
    // 4.4.4: the status at its end time (a timer can fire a few ms early, which read as "verifying" → "failed")
    this.timers.set(t.id, setTimeout(() => { t.endedAt = endTime(t); this.timers.delete(t.id); this.save(); this.onEnd({ ...t, status: statusOf(t, endTime(t) + 1) }); this.changed(); }, Math.min(wait, 2 ** 31 - 1)));
  }
  changed() { this.onChange(this.list()); }
  start({ ms, agent, source = 'command', from = '' } = {}) {
    ms = Math.round(+ms || 0);
    if (!(ms >= 1000)) throw new Error('Give it some time, e.g. 1 minute.');
    if (ms > MAX_MS) throw new Error('Agent Tasks run for 24 hours at most.');
    if (!agent?.id) throw new Error('Which agent?');
    if (this.running().length >= MAX_RUNNING) throw new Error(`${MAX_RUNNING} Agent Tasks are already running. Stop one first.`);
    const t = { id: 't' + this.now().toString(36) + Math.floor(this.rnd() * 1e6).toString(36), at: this.now(), ms, label: label(ms), eff: Math.max(1000, Math.round(ms * (paceOf(agent.id)[0] + this.rnd() * (paceOf(agent.id)[1] - paceOf(agent.id)[0])))),
      verifyMs: Math.round(2500 + this.rnd() * 2500), agent: { id: String(agent.id), name: String(agent.name || agent.id).slice(0, 40), color: agent.color || '', ...(agent.gradient ? { gradient: agent.gradient } : {}) }, source, ...(from ? { from: String(from).slice(0, 40) } : {}), ...plan(agent.id, this.rnd) };
    this.tasks.push(t);
    // keep the list short: old finished ones go
    const done = this.tasks.filter(x => x.endedAt || x.stoppedAt); if (done.length > KEEP_DONE) { const drop = new Set(done.slice(0, done.length - KEEP_DONE).map(x => x.id)); this.tasks = this.tasks.filter(x => !drop.has(x.id)); }
    this.arm(t); this.save(); this.changed();
    return { ...t, status: statusOf(t, this.now()) };
  }
  stop(id) { const t = this.tasks.find(x => x.id === id); if (!t || t.endedAt || t.stoppedAt) return false; t.stoppedAt = this.now(); clearTimeout(this.timers.get(id)); this.save(); this.changed(); return true; }
  stopAll() { let n = 0; for (const t of this.running()) { t.stoppedAt = this.now(); clearTimeout(this.timers.get(t.id)); n++; } if (n) { this.save(); this.changed(); } return n; }
  dismiss(id) { const t = this.tasks.find(x => x.id === id); if (!t) return false; if (!t.endedAt && !t.stoppedAt) { t.stoppedAt = this.now(); clearTimeout(this.timers.get(id)); } t.dismissed = true; this.save(); this.changed(); return true; }
  clear() { this.tasks = this.tasks.filter(t => !t.endedAt && !t.stoppedAt); this.save(); this.changed(); }
}

// 4.5.0 Hand-off Delegation: when a task finishes, the next one starts on its own with a random agent (never the same
// one twice in a row, if there's a choice), a random length from the chosen range and, now and then, two at once.
const HANDOFF_TIMES = [30e3, 45e3, 60e3, 90e3, 120e3, 180e3, 300e3, 600e3, 900e3, 1200e3, 1800e3];
const HANDOFF_RANGES = { short: [30e3, 120e3], medium: [60e3, 600e3], long: [300e3, 1800e3] };
function handoffPick({ agents = [], prev = '', range = 'medium', rnd = Math.random } = {}) {
  if (!agents.length) return null;
  const pool = agents.length > 1 ? agents.filter(a => a.id !== prev) : agents;
  const agent = pool[Math.min(pool.length - 1, Math.floor(rnd() * pool.length))];
  const [lo, hi] = HANDOFF_RANGES[range] || HANDOFF_RANGES.medium;
  const times = HANDOFF_TIMES.filter(t => t >= lo && t <= hi);
  const ms = times[Math.min(times.length - 1, Math.floor(rnd() * times.length))];
  return { agent, ms, count: rnd() < 0.15 ? 2 : 1 };
}

// "start a task for 5 min", "run an agent task for 90 seconds with Neodela", "Hey Nexus start a 2 hour task"
const UNIT = { s: 1e3, sec: 1e3, secs: 1e3, second: 1e3, seconds: 1e3, m: 60e3, min: 60e3, mins: 60e3, minute: 60e3, minutes: 60e3, h: 3600e3, hr: 3600e3, hrs: 3600e3, hour: 3600e3, hours: 3600e3 };
const NUM = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, fifteen: 15, twenty: 20, thirty: 30, forty: 40, 'forty-five': 45, fifty: 50, sixty: 60, ninety: 90, half: 0.5 };
function intent(text, agentNames = []) {
  const t = String(text || '').toLowerCase().replace(/^\s*(hey|ok|okay)?\s*nexus[,.!\s]*/, '').trim();
  if (!/\b(start|run|begin|launch|kick off|do|give me|make)\b/.test(t) || !/\b(agent\s+)?tasks?\b/.test(t)) return null;
  if (/\b(stop|cancel|end)\b/.test(t)) return null;
  const re = /(\d+(?:\.\d+)?|a|an|one|two|three|four|five|six|seven|eight|nine|ten|fifteen|twenty|thirty|forty|forty-five|fifty|sixty|ninety|half)[\s-]*(an?\s+)?(seconds?|secs?|minutes?|mins?|hours?|hrs?|[smh])\b/g;
  let ms = 0, m, hit = false;
  while ((m = re.exec(t))) { const n = /^\d/.test(m[1]) ? parseFloat(m[1]) : NUM[m[1]]; const u = UNIT[m[3]]; if (n && u) { ms += n * u; hit = true; } }
  if (!hit) return null;
  const count = Math.min(MAX_RUNNING, (() => { const c = t.match(/\b(\d+|two|three|four|five)\s+(agent\s+)?tasks\b/); return c ? (/^\d/.test(c[1]) ? +c[1] : NUM[c[1]]) : 1; })());
  const who = agentNames.find(n => new RegExp(`\\b(with|by|using|as|on|for)\\s+(@)?${n.replace(/[^a-z0-9]/gi, '')}\\b|@${n.replace(/[^a-z0-9]/gi, '')}\\b|\\b${n.replace(/[^a-z0-9]/gi, '')}\\b`, 'i').test(t));
  return { ms: Math.round(ms), label: label(ms), count: count || 1, agent: who || '' };
}

module.exports = { AgentTasks, statusOf, plan, intent, label, MAX_RUNNING, PACE, handoffPick, HANDOFF_RANGES };
