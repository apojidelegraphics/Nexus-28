// 4.4.4 Hacker Typer: mash any key and Nexus "hacks" in — each key types a few characters of made-up Nexus code.
// Our own take on the classic prank: agent colors, a speed slider, Auto, and two secret pop-ups
// (Alt three times: ACCESS GRANTED · Caps Lock three times: ACCESS DENIED). Nothing here runs or connects anywhere.
(function () {
  'use strict';
  const api = window.nexus, $ = id => document.getElementById(id);
  // made-up code, written for Nexus (it loops)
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
  let pos = 0, per = 4, auto = null, hidden = false;
  const MAX = 60000;   // keep the page light: older text scrolls away
  function type(n = per) {
    let s = '';
    while (s.length < n) { const take = Math.min(n - s.length, SRC.length - pos); s += SRC.slice(pos, pos + take); pos = (pos + take) % SRC.length; }
    out.textContent += s;
    if (out.textContent.length > MAX) out.textContent = out.textContent.slice(-MAX / 2);
    if (!hidden) { $('help').classList.add('gone'); hidden = true; }
    screen.scrollTop = screen.scrollHeight;
  }
  // the pop-ups
  let popT = null;
  function pop(ok) {
    const p = $('pop'); clearTimeout(popT);
    p.className = 'hk-pop ' + (ok ? 'ok' : 'no'); p.innerHTML = ok ? 'ACCESS GRANTED<small>WELCOME TO SECTOR 28</small>' : 'ACCESS DENIED<small>INTRUSION LOGGED</small>';
    p.hidden = false; popT = setTimeout(() => { p.hidden = true; }, 2600);
  }
  const taps = { Alt: [], CapsLock: [] };
  function tap(k) { const now = Date.now(), t = taps[k]; t.push(now); while (t.length && now - t[0] > 1200) t.shift(); if (t.length >= 3) { t.length = 0; pop(k === 'Alt'); } }

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') { if (!$('pop').hidden) { $('pop').hidden = true; return; } return api.windowCtl('close'); }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'w') { e.preventDefault(); return api.windowCtl('close'); }
    if (e.target.closest('input, button')) return;
    if (e.key === 'Alt' || e.key === 'CapsLock') { tap(e.key); return; }
    if (e.metaKey || e.ctrlKey) return;
    e.preventDefault();
    $('pop').hidden = true;
    type();
  });
  screen.addEventListener('mousedown', () => screen.focus());
  $('speed').oninput = e => { per = +e.target.value; try { localStorage.setItem('hk.speed', per); } catch {} };
  $('auto').onclick = () => { if (auto) { clearInterval(auto); auto = null; } else auto = setInterval(() => type(Math.max(1, Math.round(per / 2))), 45); $('auto').classList.toggle('on', !!auto); screen.focus(); };
  $('clear').onclick = () => { out.textContent = ''; pos = 0; screen.focus(); };
  document.querySelector('.hk-win').addEventListener('click', e => { const b = e.target.closest('[data-win]'); if (b) api.windowCtl(b.dataset.win); });
  try { const v = +localStorage.getItem('hk.speed'); if (v >= 1 && v <= 12) { per = v; $('speed').value = v; } } catch {}

  // agent colors (Nexus green by default)
  function color(c) { document.documentElement.style.setProperty('--hk', c); try { localStorage.setItem('hk.color', c); } catch {} }
  try { const c = localStorage.getItem('hk.color'); if (c) document.documentElement.style.setProperty('--hk', c); } catch {}
  (api.agentTasks?.agents?.() || Promise.resolve([])).then(list => {
    const cur = (() => { try { return localStorage.getItem('hk.color') || '#3dffa0'; } catch { return '#3dffa0'; } })();
    const items = [{ name: 'Nexus', color: '#3dffa0' }, ...list.filter(a => a.color && a.color !== '#3dffa0')];
    $('agents').innerHTML = items.map(a => `<button style="--c:${a.color}" data-c="${a.color}" title="${String(a.name).replace(/"/g, '')}" class="${a.color === cur ? 'on' : ''}"></button>`).join('');
    $('agents').onclick = e => { const b = e.target.closest('[data-c]'); if (!b) return; color(b.dataset.c); $('agents').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); screen.focus(); };
  }).catch(() => {});
  if (window.nexusPlatform?.win) document.documentElement.classList.add('win');
  screen.focus();
})();
