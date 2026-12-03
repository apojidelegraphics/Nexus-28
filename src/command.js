// 4.8.0 Command Center ("Jarvis mode"): a fullscreen window with a big orb and HUD panels around it.
// This file holds the parts that don't need Electron, so they can be tested on their own:
//   PANELS / DEFAULTS · clean(settings.command) · cleanLayout(list) · createSys({ exec }) → { stats() } · summarize helpers
'use strict';
const os = require('os');

// Every panel the Command Center can show, in the order they first appear. 'side' is where it starts (l / r / b).
const PANELS = [
  { id: 'clock', name: 'Clock & weather', side: 'l' },
  { id: 'system', name: 'System', side: 'l' },
  { id: 'calendar', name: 'Calendar & reminders', side: 'l' },
  { id: 'goals', name: 'Goals, study & streak', side: 'l' },
  { id: 'tasks', name: 'Agent Tasks & Hand-off', side: 'r' },
  { id: 'mission', name: 'Mission', side: 'r' },
  { id: 'music', name: 'Now playing', side: 'r' },
  { id: 'home', name: 'Nexus at Home', side: 'r' },
  { id: 'transcript', name: 'Transcript & chat', side: 'b' },
  { id: 'news', name: 'Apoji News ticker', side: 'b' }
];
const IDS = PANELS.map(p => p.id);
const DEFAULTS = {
  style: 'solid',          // 'solid' (a dark screen) or 'glass' (see-through, your desktop shows behind it)
  display: 'primary',      // 'primary', 'cursor' (the screen your mouse is on) or a display id
  boot: true,              // the boot sequence when it opens
  bootVoice: true,         // say a line when it opens (only if voice replies are on)
  sounds: true, volume: 40,
  ambient: true, ambientMin: 3,   // dim to a calm clock-and-orb screen after this many idle minutes
  scan: true,              // the scanning sweep while an agent uses a tool
  layout: PANELS.map(p => ({ id: p.id, side: p.side, on: true }))
};
const clamp = (n, a, b, d) => { n = +n; return Number.isFinite(n) ? Math.max(a, Math.min(b, Math.round(n))) : d; };

function cleanLayout(list) {
  const seen = new Set(), out = [];
  for (const x of Array.isArray(list) ? list : []) {
    if (!x || !IDS.includes(x.id) || seen.has(x.id)) continue;
    seen.add(x.id); out.push({ id: x.id, side: ['l', 'r', 'b'].includes(x.side) ? x.side : PANELS.find(p => p.id === x.id).side, on: x.on !== false });
  }
  for (const p of PANELS) if (!seen.has(p.id)) out.push({ id: p.id, side: p.side, on: true });   // panels added in later versions
  return out;
}
function clean(c = {}) {
  c = c && typeof c === 'object' ? c : {};
  return {
    style: c.style === 'glass' ? 'glass' : 'solid',
    display: c.display === 'cursor' || /^\d{1,12}$/.test(String(c.display || '')) ? String(c.display) : 'primary',
    boot: c.boot !== false, bootVoice: c.bootVoice !== false,
    sounds: c.sounds !== false, volume: clamp(c.volume, 0, 100, DEFAULTS.volume),
    ambient: c.ambient !== false, ambientMin: clamp(c.ambientMin, 1, 60, DEFAULTS.ambientMin),
    scan: c.scan !== false,
    layout: cleanLayout(c.layout)
  };
}

// ---------- system stats (CPU from the change in os.cpus() times, memory, battery, network)
function parsePmset(txt) {
  // "Now drawing from 'Battery Power'\n -InternalBattery-0 (id=…)	87%; discharging; 4:12 remaining present: true"
  const m = String(txt || '').match(/(\d{1,3})%;\s*([a-z ]+);\s*([0-9:]+|\(no estimate\))?/i);
  if (!m) return null;
  const state = m[2].trim().toLowerCase();
  return { pct: +m[1], charging: /^charg|charged|finishing/.test(state) || /AC Power/.test(txt), state, left: m[3] && /\d/.test(m[3]) ? m[3] : '' };
}
function createSys({ exec, platform = process.platform, readFile } = {}) {
  let last = os.cpus().map(c => c.times), lastAt = Date.now(), bat = { at: 0, v: null };
  function cpu() {
    const now = os.cpus().map(c => c.times);
    let idle = 0, total = 0;
    now.forEach((t, i) => { const p = last[i] || t; const tot = Object.keys(t).reduce((s, k) => s + (t[k] - (p[k] || 0)), 0); total += tot; idle += t.idle - (p.idle || 0); });
    last = now; lastAt = Date.now();
    return total > 0 ? Math.max(0, Math.min(100, Math.round((1 - idle / total) * 100))) : 0;
  }
  async function battery() {
    if (Date.now() - bat.at < 60e3) return bat.v;
    bat.at = Date.now();
    try {
      if (platform === 'darwin' && exec) bat.v = parsePmset(await exec('pmset', ['-g', 'batt']));
      else if (platform === 'win32' && exec) {
        const out = String(await exec('powershell', ['-NoProfile', '-Command', '$b=Get-CimInstance Win32_Battery; if($b){"$($b.EstimatedChargeRemaining);$($b.BatteryStatus)"}'])).trim();
        const [p, st] = out.split(';'); bat.v = p ? { pct: +p, charging: ['2', '6', '7', '8', '9'].includes(String(st).trim()), state: '', left: '' } : null;
      } else if (readFile) {
        const pct = +String(await readFile('/sys/class/power_supply/BAT0/capacity')).trim(), st = String(await readFile('/sys/class/power_supply/BAT0/status')).trim();
        bat.v = Number.isFinite(pct) ? { pct, charging: /charg|full/i.test(st) && !/dis/i.test(st), state: st.toLowerCase(), left: '' } : null;
      }
    } catch { bat.v = null; }
    return bat.v;
  }
  function net() {
    const nets = os.networkInterfaces(), up = [];
    for (const [name, list] of Object.entries(nets)) for (const a of list || []) if (!a.internal && a.family === 'IPv4') up.push(name);
    const kind = up.find(n => /^en0$|wi-?fi|wlan|wireless/i.test(n)) ? 'Wi-Fi' : up.length ? 'Wired' : '';
    return { online: up.length > 0, kind, count: up.length };   // no addresses: nobody needs those on a big screen
  }
  async function stats() {
    if (Date.now() - lastAt < 200) await new Promise(r => setTimeout(r, 250));   // the first reading needs a moment to measure
    const total = os.totalmem(), free = os.freemem();
    return { cpu: cpu(), cores: os.cpus().length, mem: { used: total - free, total, pct: Math.round((1 - free / total) * 100) }, battery: await battery(), net: net(),
      uptime: Math.round(os.uptime()), load: os.loadavg()[0], host: os.hostname().replace(/\.local$/, '').slice(0, 40), platform };
  }
  return { stats, cpu, net, battery };
}

// ---------- shaping data for the panels (kept small: this is sent every few seconds)
const shortTask = t => ({ id: t.id, label: String(t.label || '').slice(0, 80), agent: t.agent ? { name: t.agent.name, color: t.agent.color } : null, k: t.status?.k || 'run', p: Math.round(t.status?.p || 0), endsAt: t.status?.endsAt || 0, source: t.source || '' });
function missionView(m) {
  if (!m || !m.id) return null;
  const steps = (Array.isArray(m.activity) ? m.activity : []).slice(-8).map(a => ({ label: String(a.label || a.tool || 'Step').slice(0, 60), tool: a.tool || '', status: a.status || 'done' }));
  return { id: m.id, title: String(m.title || m.goal || 'Mission').slice(0, 80), status: m.status || 'running', round: m.round || 0, budget: m.budget || 0, elapsed: m.elapsed || 0, steps, error: m.error ? String(m.error).slice(0, 160) : '' };
}
function homeView(h) {
  if (!h || !h.role || h.role === 'off') return null;
  const srv = h.server || {}, sync = h.syncState || {};
  return { role: h.role, name: h.serverName || srv.name || '', online: h.role === 'server' ? !!srv.running : !!h.client?.ok, devices: (srv.devices || []).length || 0,
    devicesOn: (srv.devices || []).filter(d => d.online).length, agents: srv.agents?.on || 0, lastSync: sync.at || sync.last || 0, backupAt: srv.lastBackup?.at || h.backup?.lastAt || 0 };
}
const newsView = list => (Array.isArray(list) ? list : []).slice(0, 8).map(n => ({ kind: n.kind, title: String(n.headline ? `${n.title}: ${n.headline}` : n.title || '').slice(0, 120), at: n.at || 0, key: n.key }));
const calView = (events, now = Date.now()) => (Array.isArray(events) ? events : []).map(e => ({ title: String(e.title || 'Event').slice(0, 80), start: (+e.start || 0) * 1000, end: (+e.end || 0) * 1000, allDay: !!e.allDay, cal: String(e.calendar || '').slice(0, 30) }))
  .filter(e => e.end > now || e.allDay).sort((a, b) => a.start - b.start).slice(0, 6);

module.exports = { PANELS, DEFAULTS, clean, cleanLayout, createSys, parsePmset, shortTask, missionView, homeView, newsView, calView };
