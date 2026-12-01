// 4.4.4 Nexus Terminal (Hacker Typer): mash any key and Nexus "hacks" in. 4.5.0: the app's theme, a command line
// (/help), port scans and opening ports, password cracking, traces, firewall bypass, downloads, decrypting, a system
// monitor, matrix rain and a self-destruct — and Auto does all of it on its own. Just for fun: nothing here runs, scans
// or connects to anything (the window can't even reach the network).
(function () {
  'use strict';
  const api = window.nexus, $ = id => document.getElementById(id);
  const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1)), pick = a => a[Math.floor(Math.random() * a.length)];
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const SRC = `/* NEXUS '28 :: plexiagent uplink — Containment Sector 28 */
#include <nexus/lentos.h>
#include <nexus/cloudgather.h>
#include "lattice/core.h"

#define SECTOR        28
#define HANDSHAKE_KEY 0x4E58_3238
#define MAX_NODES     4096

typedef struct node_t {
    uint64_t  id;
    uint8_t   tier;          /* free · plus · pro · ultra */
    lentos_t *mind;
    struct node_t *next;
} node_t;

static node_t *grid[MAX_NODES];
static volatile int uplink_ready = 0;

int plexi_handshake(int port, const char *agent) {
    session_t *s = cloudgather_open(port, HANDSHAKE_KEY);
    if (!s) return -EPLEXI;
    s->agent = lentintity_find(agent);
    for (int i = 0; i < SECTOR; i++) {
        s->cipher[i] ^= rotl64(HANDSHAKE_KEY, i * 7) & 0xFF;
        if (s->cipher[i] == 0x00) s->cipher[i] = quantum_seed(i);
    }
    return cloudgather_commit(s, SUDO | VERIFY_HASH);
}

void spawn_mesh(node_t *root, size_t depth) {
    if (!root || depth > 12) return;
    for (node_t *n = root; n; n = n->next) {
        n->mind = lentos_spawn(n->tier, LENTOS_SYNC | NEURAL_MATRIX);
        route_packet(n->id, decode_matrix(n->mind, depth));
        spawn_mesh(n->next, depth + 1);
    }
}

> sudo.cloudgather --sector 28 --agent paragon --stealth
[ ok ] binding routing nodes ............ 4096/4096
[ ok ] decrypting lattice shards ........ 28/28
[warn] axiom heartbeat detected — keep the cage sealed
[ ok ] neural matrix aligned (Δ 0.0028)

async function breach(target) {
  const keys = await nexus.lentos.harvest(target, { depth: 28 });
  const map  = keys.map(k => k.rotate(0x28).xor(HANDSHAKE)).filter(Boolean);
  for await (const shard of nexus.stream(map)) {
    progress.tick(shard.size);
    if (shard.flag === 'CAGE_OPEN') throw new ContainmentError('Axiom is loose');
  }
  return nexus.compile(map, { optimize: 'flash', verify: 'neodela' });
}

while (!uplink_ready) {
    uplink_ready = plexi_handshake(2828, "lyte") == 0;
    flush_cache(CACHE_ALL);
}
printf("UPLINK ESTABLISHED :: node %llu online\\n", grid[0]->id);

`;
  const out = $('out'), screen = $('screen');
  let pos = 0, per = 4, auto = null, hidden = false, sound = false, busy = 0, rush = false;
  const MAX_NODES = 1500;
  let text = null;   // the text node code is typed into
  const scroll = () => { screen.scrollTop = screen.scrollHeight; };
  const gone = () => { if (!hidden) { $('help').classList.add('gone'); hidden = true; } };
  function trim() { while (out.childNodes.length > MAX_NODES) out.removeChild(out.firstChild); }
  function type(n = per) {
    let s = '';
    while (s.length < n) { const take = Math.min(n - s.length, SRC.length - pos); s += SRC.slice(pos, pos + take); pos = (pos + take) % SRC.length; }
    if (!text || text.parentNode !== out || out.lastChild !== text) { text = document.createTextNode(''); out.appendChild(text); }
    text.data += s; if (text.data.length > 40000) text.data = text.data.slice(-20000);
    gone(); trim(); scroll(); blip();
  }
  // a block of output (one line), returned so it can be updated
  function line(html = '', cls = '') { const d = document.createElement('div'); d.className = 'ev ' + cls; d.innerHTML = html; out.appendChild(d); text = null; gone(); trim(); scroll(); return d; }
  const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  const step = ms => wait(rush ? Math.min(ms, 25) : ms);
  async function progress(label, ms = 1800) {
    const d = line(`${esc(label)} <span class="bar"><i style="width:0"></i></span> <span class="pc">0%</span>`);
    const n = 24; for (let i = 1; i <= n; i++) { await step(ms / n); d.querySelector('i').style.width = (i / n * 100) + '%'; d.querySelector('.pc').textContent = Math.round(i / n * 100) + '%'; }
    return d;
  }
  const ip = () => `${rnd(10, 223)}.${rnd(0, 255)}.${rnd(0, 255)}.${rnd(1, 254)}`;
  const host = () => pick(['sector28.lentos.net', 'core.cloudgather.io', 'vault.apoji.local', 'node-4096.plexi.grid', 'lattice.nexus28.sys', ip()]);
  const SERVICES = { 21: 'ftp', 22: 'ssh', 23: 'telnet', 25: 'smtp', 53: 'dns', 80: 'http', 110: 'pop3', 143: 'imap', 443: 'https', 1337: 'leet', 2828: 'plexi-uplink', 3306: 'mysql', 5432: 'postgres', 6379: 'redis', 8080: 'http-alt', 27017: 'mongodb' };
  const openPorts = new Set();
  function paintPorts() { $('mPorts').textContent = openPorts.size ? [...openPorts].sort((a, b) => a - b).map(p => `${p}/${SERVICES[p] || 'tcp'}`).join('  ') : 'none'; }

  // ---------- the hacks (each one is a short animated show)
  const HACKS = {
    async help() {
      line([
        '<span class="big">NEXUS TERMINAL — COMMANDS</span>',
        '  scan [host]        scan a host for open ports', '  open [port]        open a port (try open 2828)', '  close [port]       close it again',
        '  crack [user]       crack a password', '  trace [host]       trace the route', '  firewall           bypass the firewall',
        '  download [file]    pull a file', '  decrypt            decrypt an intercepted message', '  matrix             matrix rain on/off',
        '  monitor            system monitor on/off', '  selfdestruct       you know what this does (Esc cancels)', '  auto               hack on its own', '  clear              start over',
        '<span class="dim">Just for fun: nothing here really scans, opens or connects to anything.</span>'].join('\n'));
    },
    async scan(arg) {
      const h = arg || host(), ports = Object.keys(SERVICES).map(Number);
      line(`<span class="warn">$ nmap -sS -T4 ${esc(h)}</span>\nStarting port scan on ${esc(h)} (${ip()})…`);
      await progress('SCANNING 65535 PORTS', 1600);
      const found = ports.filter(() => Math.random() < .3); if (!found.length) found.push(2828);
      for (const p of found) { await step(140); const st = p === 2828 || Math.random() < .7 ? 'open' : 'filtered'; line(`PORT ${String(p).padEnd(6)}${st.padEnd(9)}${SERVICES[p]}`, st === 'open' ? 'ok' : 'warn'); }
      line(`<span class="dim">Scan done: ${found.length} interesting ports on ${esc(h)}.</span>`);
    },
    async open(arg) {
      const p = Math.max(1, Math.min(65535, parseInt(arg, 10) || pick([22, 443, 1337, 2828, 3306, 8080, 27017])));
      line(`<span class="warn">$ plexi --open-port ${p} --stealth</span>`);
      for (const s of ['binding socket', 'spoofing handshake', 'punching through NAT', 'injecting ACK flood mask']) { await step(rnd(220, 480)); line(`  [ .. ] ${s}`, 'dim'); }
      await progress(`OPENING PORT ${p}`, 1400);
      openPorts.add(p); paintPorts();
      line(`PORT ${p}/${SERVICES[p] || 'tcp'} OPEN`, 'ok big');
    },
    async close(arg) {
      const p = parseInt(arg, 10) || [...openPorts].pop();
      if (!p || !openPorts.has(p)) return void line('No open port to close. Try open 2828.', 'warn');
      await progress(`CLOSING PORT ${p}`, 700); openPorts.delete(p); paintPorts(); line(`PORT ${p} CLOSED`, 'dim');
    },
    async crack(arg) {
      const user = arg || pick(['root', 'admin', 'paragon', 'sysop', 'neodela', 'guest']);
      const pw = pick(['Lentos#28', 'qu4ntum!', 'n3xus_core', 'hunter2', 'Pl3xi$2828', 'axiom-cage']);
      line(`<span class="warn">$ hydra -l ${esc(user)} -P rockyou.txt ssh://${host()}</span>`);
      const d = line(''); const set = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%_-';
      for (let i = 0; i <= pw.length; i++) for (let k = 0; k < (rush ? 1 : 6); k++) {
        d.innerHTML = `password: <span class="ok">${esc(pw.slice(0, i))}</span>${esc(Array.from({ length: pw.length - i }, () => pick([...set])).join(''))}`; await step(40);
      }
      line(`[22][ssh] host: ${ip()}  login: ${esc(user)}  password: ${esc(pw)}`, 'ok');
    },
    async trace(arg) {
      const h = arg || host(); line(`<span class="warn">$ traceroute ${esc(h)}</span>`);
      const hops = rnd(6, 11);
      for (let i = 1; i <= hops; i++) { await step(rnd(180, 380)); line(`${String(i).padStart(2)}  ${pick(['gw', 'core', 'edge', 'bb', 'ix'])}${rnd(1, 99)}.${pick(['lentos', 'plexi', 'sector28', 'cloudgather', 'grid'])}.net (${ip()})  ${rnd(2, 40)}.${rnd(100, 999)} ms`); }
      line(`${String(hops + 1).padStart(2)}  ${esc(h)}  TARGET REACHED`, 'ok');
    },
    async firewall() {
      line('<span class="warn">$ sudo plexi --firewall bypass --layer all</span>');
      for (const l of ['LAYER 1  PACKET FILTER', 'LAYER 2  STATEFUL INSPECTION', 'LAYER 3  INTRUSION DETECTION', 'LAYER 4  QUANTUM ICE']) await progress(l, rnd(700, 1300));
      line('FIREWALL BYPASSED', 'ok big');
    },
    async download(arg) {
      const f = arg || pick(['lattice_core.bin', 'axiom_cage_keys.enc', 'sector28_blueprints.zip', 'neural_matrix.dat', 'paragon_weights.safetensors']);
      const size = rnd(80, 900); line(`<span class="warn">$ scp root@${host()}:/vault/${esc(f)} .</span>`);
      const d = line(''); for (let i = 0; i <= 30; i++) { d.innerHTML = `${esc(f)} <span class="bar"><i style="width:${i / 30 * 100}%"></i></span> ${Math.round(size * i / 30)}/${size} MB  ${rnd(20, 90)}.${rnd(0, 9)} MB/s`; await step(70); }
      line(`${esc(f)} saved (${size} MB, checksum ok)`, 'ok');
    },
    async decrypt() {
      const msg = pick(['THE CAGE IS OPEN AT 0300', 'MEET AT NODE 4096 — BRING THE LATTICE KEY', 'PARAGON KNOWS. MOVE THE UPLINK.', 'SECTOR 28 GOES DARK AT MIDNIGHT', 'THE NEXT AGENT IS ALREADY HERE']);
      line('<span class="warn">$ plexi --decrypt intercept.bin --cipher AES-4096</span>');
      const d = line('', 'big'); const set = '█▓▒░#@$%&*+=?/\\<>01';
      for (let r = 0; r <= 18; r++) { d.textContent = [...msg].map((c, i) => c === ' ' ? ' ' : i / msg.length < r / 18 ? c : pick([...set])).join(''); await step(70); }
      d.className = 'ev big ok';
    },
    async matrix() { rain(!rainOn); line(rainOn ? 'matrix rain: ON' : 'matrix rain: OFF', 'dim'); },
    async monitor() { mon(!monOn); line(monOn ? 'system monitor: ON' : 'system monitor: OFF', 'dim'); },
    async selfdestruct() {
      sd = true; line('SELF-DESTRUCT SEQUENCE ENGAGED — press Esc to abort', 'bad big');
      for (let i = 10; i > 0; i--) { if (!sd) return void line('Self-destruct aborted.', 'ok'); popShow('no', String(i), 'SELF-DESTRUCT'); await wait(900); }
      if (!sd) return void line('Self-destruct aborted.', 'ok');
      popShow('boom', 'BOOM', 'JUST KIDDING'); sd = false; line('…just kidding. Everything is fine.', 'dim');
    },
    async clear() { out.textContent = ''; text = null; pos = 0; openPorts.clear(); paintPorts(); },
    async auto() { toggleAuto(); }
  };
  const AUTO_HACKS = ['scan', 'open', 'open', 'crack', 'trace', 'firewall', 'download', 'decrypt'];
  async function run(name, arg = '') {
    const fn = HACKS[name]; if (!fn) return void line(`command not found: ${esc(name)} (try help)`, 'bad');
    busy++; try { await fn(arg); } finally { busy--; rush = false; }
  }

  // ---------- matrix rain
  let rainOn = false, rainRaf = 0;
  function rain(on) {
    rainOn = on; const c = $('rain'); c.hidden = !on; cancelAnimationFrame(rainRaf); if (!on) return;
    const x = c.getContext('2d'), col = getComputedStyle(document.documentElement).getPropertyValue('--hk').trim() || '#3dffa0';
    const fit = () => { c.width = innerWidth; c.height = innerHeight; }; fit();
    const fs = 14; let drops = Array.from({ length: Math.ceil(c.width / fs) }, () => Math.random() * -50);
    let last = 0; const chars = 'アイウエオカキクケコサシスセソ0123456789NEXUS28';
    const tick = t => { rainRaf = requestAnimationFrame(tick); if (t - last < 50) return; last = t;
      if (drops.length !== Math.ceil(c.width / fs)) { fit(); drops = Array.from({ length: Math.ceil(c.width / fs) }, () => Math.random() * -50); }
      x.fillStyle = 'rgba(0,0,0,.08)'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = col; x.font = fs + 'px monospace';
      drops.forEach((y, i) => { x.fillText(pick([...chars]), i * fs, y * fs); drops[i] = y * fs > c.height && Math.random() > .975 ? 0 : y + 1; }); };
    rainRaf = requestAnimationFrame(tick);
  }
  // ---------- system monitor
  let monOn = false, monT = 0; const series = { cpu: [], net: [], mem: [] };
  function mon(on) {
    monOn = on; $('mon').hidden = !on; clearInterval(monT); if (!on) return;
    const col = getComputedStyle(document.documentElement).getPropertyValue('--hk').trim() || '#3dffa0';
    const draw = (id, arr, max) => { const c = $(id), x = c.getContext('2d'); x.clearRect(0, 0, c.width, c.height); x.strokeStyle = col; x.lineWidth = 1.5; x.beginPath(); arr.forEach((v, i) => { const px = i / 39 * c.width, py = c.height - v / max * (c.height - 4) - 2; i ? x.lineTo(px, py) : x.moveTo(px, py); }); x.stroke(); };
    const bump = (arr, v) => { arr.push(v); if (arr.length > 40) arr.shift(); };
    monT = setInterval(() => {
      const hot = busy ? 30 : 0;
      bump(series.cpu, Math.min(100, rnd(8, 35) + hot + (auto ? 15 : 0))); bump(series.net, Math.max(0, rnd(0, 20) + hot * 2)); bump(series.mem, Math.min(100, 40 + rnd(0, 8) + hot / 2));
      $('mCpu').textContent = series.cpu.at(-1) + '%'; $('mNet').textContent = series.net.at(-1) + ' MB/s'; $('mMem').textContent = series.mem.at(-1) + '%';
      draw('gCpu', series.cpu, 100); draw('gNet', series.net, 100); draw('gMem', series.mem, 100);
    }, 400);
  }
  // ---------- pop-ups
  let popT = null, sd = false;
  function popShow(kind, big, small) { const p = $('pop'); clearTimeout(popT); p.className = 'hk-pop ' + kind; p.innerHTML = `${esc(big)}<small>${esc(small)}</small>`; p.hidden = false; popT = setTimeout(() => { p.hidden = true; }, 2600); }
  const taps = { Alt: [], CapsLock: [] };
  function tap(k) { const now = Date.now(), t = taps[k]; t.push(now); while (t.length && now - t[0] > 1200) t.shift(); if (t.length >= 3) { t.length = 0; k === 'Alt' ? popShow('ok', 'ACCESS GRANTED', 'WELCOME TO SECTOR 28') : popShow('no', 'ACCESS DENIED', 'INTRUSION LOGGED'); } }
  // ---------- key sounds (WebAudio blips, off unless you turn them on)
  let ac = null;
  function blip() { if (!sound) return; try { ac = ac || new AudioContext(); const o = ac.createOscillator(), g = ac.createGain(); o.type = 'square'; o.frequency.value = rnd(500, 900); g.gain.value = .015; o.connect(g); g.connect(ac.destination); o.start(); o.stop(ac.currentTime + .025); } catch { /* no audio */ } }

  // ---------- Auto: types code and, every few seconds, runs a hack (ports included)
  let autoNext = 0;
  function toggleAuto() {
    if (auto) { clearInterval(auto); auto = null; }
    else { autoNext = Date.now() + rnd(2500, 5000); auto = setInterval(() => { if (busy) return; if (Date.now() > autoNext) { autoNext = Date.now() + rnd(6000, 12000); run(pick(AUTO_HACKS)); } else type(Math.max(1, Math.round(per / 2))); }, 45); }
    $('auto').classList.toggle('on', !!auto);
  }

  // ---------- input
  const cmdForm = $('cmdForm'), cmd = $('cmd');
  function openCmd() { cmdForm.hidden = false; cmd.value = ''; cmd.focus(); }
  cmdForm.addEventListener('submit', e => { e.preventDefault(); const v = cmd.value.trim().replace(/^\//, ''); cmd.value = ''; cmdForm.hidden = true; screen.focus(); if (!v) return; const [name, ...rest] = v.split(/\s+/); line(`> ${esc(v)}`, 'dim'); run(name.toLowerCase().replace(/[^a-z]/g, ''), rest.join(' ')); });
  cmd.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); cmdForm.hidden = true; screen.focus(); } });
  document.addEventListener('keydown', e => {
    if (e.target === cmd) return;
    if (e.key === 'Escape') { if (sd) { sd = false; $('pop').hidden = true; return; } if (!$('pop').hidden) { $('pop').hidden = true; return; } return api.windowCtl('close'); }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'w') { e.preventDefault(); return api.windowCtl('close'); }
    if (e.target.closest('input, button')) return;
    if (e.key === 'Alt' || e.key === 'CapsLock') { tap(e.key); return; }
    if (e.metaKey || e.ctrlKey) return;
    e.preventDefault();
    if (e.key === '/') return openCmd();
    $('pop').hidden = true;
    if (busy) { rush = true; return; }   // keys hurry the current hack along
    type();
  });
  screen.addEventListener('mousedown', () => screen.focus());
  $('tools').addEventListener('click', e => { const b = e.target.closest('[data-run]'); if (b && !busy) run(b.dataset.run); screen.focus(); });
  $('speed').oninput = e => { per = +e.target.value; try { localStorage.setItem('hk.speed', per); } catch {} };
  $('auto').onclick = () => { toggleAuto(); screen.focus(); };
  $('sound').onclick = () => { sound = !sound; $('sound').classList.toggle('on', sound); try { localStorage.setItem('hk.sound', sound ? '1' : ''); } catch {} screen.focus(); };
  document.querySelector('.hk-win').addEventListener('click', e => { const b = e.target.closest('[data-win]'); if (b) api.windowCtl(b.dataset.win); });
  try { const v = +localStorage.getItem('hk.speed'); if (v >= 1 && v <= 12) { per = v; $('speed').value = v; } sound = localStorage.getItem('hk.sound') === '1'; $('sound').classList.toggle('on', sound); } catch {}

  // ---------- the app's theme (4.5.0: no more color dots)
  const theme = s => { try { window.NexusTheme?.apply(s || {}); } catch { /* default green */ } if (rainOn) rain(true); };
  api.agentTasks?.list?.().then(r => theme(r.settings)).catch(() => {});
  api.onSettings?.(theme);
  if (window.nexusPlatform?.win) document.documentElement.classList.add('win');
  window.NexusTerminal = { run, type, openPorts, get busy() { return busy; } };   // for the smoke test
  screen.focus();
})();
