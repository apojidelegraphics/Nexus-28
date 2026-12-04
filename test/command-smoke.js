// 4.8.0: the Command Center opens fullscreen with its orb and panels, boots (and can be skipped), fills its panels with
// live data, saves a layout change, goes ambient, and Esc closes it.
// NEXUS_HELPER=test/fake-helper.js xvfb-run -a npx electron --no-sandbox test/command-smoke.js   (SHOT=dir saves screenshots)
const { app, BrowserWindow } = require('electron');
const path = require('path'), fs = require('fs');
const dir = path.join(require('os').tmpdir(), 'nexus-ccsmoke');
fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify({ onboarded: true, seenWhatsNew: '9.9.9', termsSeen: '9.9', nickname: 'Lucas',
  weeklyGoals: { week: require('../src/goals').week(), items: [{ id: 'g1', text: 'Finish the Jarvis update', done: false }, { id: 'g2', text: 'Study 20 cards', done: true }] },
  chatReminders: [{ id: 'r1', at: Date.now() + 42 * 60e3, note: 'Stand-up call' }] }));
app.setPath('userData', dir); process.env.NEXUS_KEEP_USERDATA = '1';
app.commandLine.appendSwitch('password-store', 'basic');
// a mock model: first turn uses fetch_url (so the scan sweep shows), then answers
const http = require('http');
let sawScan = false;
const model = http.createServer((req, res) => { let raw = ''; req.on('data', c => raw += c); req.on('end', () => {
  const sse = ev => { res.writeHead(200, { 'Content-Type': 'text/event-stream' }); res.end(ev.map(e => `data: ${JSON.stringify(e)}\n\n`).join('') + 'data: [DONE]\n\n'); };
  if (req.url === '/page') { res.writeHead(200, { 'Content-Type': 'text/html' }); return setTimeout(() => res.end('<title>P</title><p>The code word is ORBIT.</p>'), 900); }
  let body = {}; try { body = JSON.parse(raw); } catch { return res.end('{}'); }
  const tool = (body.messages || []).find(m => m.role === 'tool');
  if (!tool) return sse([{ choices: [{ delta: { tool_calls: [{ index: 0, id: 'c1', type: 'function', function: { name: 'fetch_url', arguments: JSON.stringify({ url: `http://127.0.0.1:${model.address().port}/page` }) } }] } }] }]);
  sse([{ choices: [{ delta: { content: `**Command Center online.** The word is ${/ORBIT/.test(tool.content) ? 'ORBIT' : 'unknown'}.` } }] }]);
}); }).listen(0);
const wait = ms => new Promise(r => setTimeout(r, ms));
const find = re => BrowserWindow.getAllWindows().find(w => !w.isDestroyed() && re.test(w.webContents.getURL()));
const fail = (why, x) => { console.log('CCSMOKE FAIL ' + why, JSON.stringify(x || {})); app.exit(1); };
app.whenReady().then(async () => {
  const { safeStorage } = require('electron'); if (!safeStorage.isEncryptionAvailable() && safeStorage.setUsePlainTextEncryption) safeStorage.setUsePlainTextEncryption(true);
  require('../main.js');
  await wait(4500);
  const hud = find(/index\.html/); if (!hud) return fail('no hud');
  hud.show(); await wait(500);
  await hud.webContents.executeJavaScript(`window.nexus.command.open()`);
  await wait(1200);
  const w = find(/command\.html/); if (!w) return fail('no command window');
  const errs = []; w.webContents.on('console-message', (...a) => { const ev = a[0]; const lvl = ev?.level ?? a[1]; const msg = ev?.message ?? a[2]; if (lvl === 'error' || lvl === 3) errs.push(String(msg)); });
  const js = s => w.webContents.executeJavaScript(s);
  const booting = await js(`!document.getElementById('boot').hidden`);
  if (process.env.SHOT) { await wait(900); fs.writeFileSync(path.join(process.env.SHOT, 'command-boot.png'), (await w.capturePage()).toPNG()); }
  await wait(2600);
  const bounds = w.getBounds(), disp = require('electron').screen.getPrimaryDisplay().bounds;
  await wait(5600);   // one data push
  const look = await js(`({ panels: [...document.querySelectorAll('.pn')].map(p => p.dataset.panel), bootGone: document.getElementById('boot').hidden,
    clock: document.querySelector('[data-live="clock"]')?.textContent || '', cpu: document.querySelector('[data-panel="system"] .meter span:last-child')?.textContent || '',
    goals: document.querySelectorAll('[data-goal]').length, rem: /Stand-up call/.test(document.querySelector('[data-panel="calendar"]')?.textContent || ''),
    agent: document.getElementById('agentName').textContent, orbW: document.getElementById('orb').width })`);
  if (process.env.SHOT) fs.writeFileSync(path.join(process.env.SHOT, 'command.png'), (await w.capturePage()).toPNG());
  // its own chat: a question → the scan sweep while the tool runs → an answer card + transcript
  await hud.webContents.executeJavaScript(`window.nexus.setSettings({ bindings: { paragon: { provider: 'ollama', model: 'mock' } }, baseUrls: { ollama: 'http://127.0.0.1:${model.address().port}/v1' } })`);
  await js(`document.getElementById('ccInput').value = 'What is the code word?'; document.getElementById('ccSend').click()`);
  for (let i = 0; i < 40 && !sawScan; i++) { await wait(100); sawScan = await js(`!document.getElementById('scan').hidden`); }
  if (process.env.SHOT && sawScan) fs.writeFileSync(path.join(process.env.SHOT, 'command-scan.png'), (await w.capturePage()).toPNG());
  let chat = null;
  for (let i = 0; i < 60; i++) { await wait(200); chat = await js(`({ card: document.querySelector('#cards .card:not(.help) .md')?.textContent || '', tr: document.getElementById('trList')?.textContent || '', scan: !document.getElementById('scan').hidden })`); if (chat.card) break; }
  await wait(400);
  if (process.env.SHOT) fs.writeFileSync(path.join(process.env.SHOT, 'command-answer.png'), (await w.capturePage()).toPNG());
  // 4.8.1: voice first (the text box is hidden until ⌨), and "Hey Nexus, …" goes to the Command Center, not Quick Ask
  const voiceFirst = await js(`!document.getElementById('ccVoice').hidden && document.getElementById('ccType').hidden && /Hey Nexus|Space/.test(document.getElementById('ccHint').textContent)`);
  await js(`document.getElementById('ccKb').click()`); await wait(150);
  const typing = await js(`!document.getElementById('ccType').hidden && document.activeElement?.id === 'ccInput'`);
  w.webContents.send('cmd:wake', { text: 'what is the code word again' });
  let woke = null;
  for (let i = 0; i < 60; i++) { await wait(200); woke = await js(`document.querySelectorAll('#cards .card').length >= 1 && (document.getElementById('trList')?.textContent || '')`); if (woke && /code word again[\s\S]*ORBIT/.test(woke)) break; }
  const quickShown = !!BrowserWindow.getAllWindows().find(x => !x.isDestroyed() && /quick\.html/.test(x.webContents.getURL()) && x.isVisible());
  // 4.8.2: answer cards stay inside the middle (they used to run over the bottom panels)
  const fz = await js(`(() => { const c = document.querySelector('.cc-center').getBoundingClientRect(), k = document.querySelector('#cards .card')?.getBoundingClientRect(); return k ? (k.bottom <= c.bottom + 1 ? 1 : 0) : 1; })()`);
  // 4.8.4: drag the System panel by its title to the top of the right column; it snaps there and is saved
  const dragged = await js(`(async () => {
    const h = document.querySelector('[data-panel="system"] > h3'), r = h.getBoundingClientRect(), t = document.getElementById('colR').getBoundingClientRect();
    const ev = (type, x, y) => document.dispatchEvent(new PointerEvent(type, { bubbles: true, clientX: x, clientY: y, button: 0 }));
    h.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: r.left + 20, clientY: r.top + 8, button: 0 }));
    ev('pointermove', r.left + 40, r.top + 30); await new Promise(x => setTimeout(x, 50));
    ev('pointermove', t.left + 40, t.top + 6); await new Promise(x => setTimeout(x, 50));
    const slot = !!document.querySelector('#colR > .pn-slot') && !!document.querySelector('.pn-ghost');
    ev('pointerup', t.left + 40, t.top + 6); await new Promise(x => setTimeout(x, 700));
    return { slot, first: document.querySelector('#colR > .pn')?.dataset.panel, ghostGone: !document.querySelector('.pn-ghost, .pn-slot') };
  })()`);
  const dragSaved = await hud.webContents.executeJavaScript(`window.nexus.init().then(b => (b.settings.command.layout || []).find(x => x.id === 'system'))`);
  // layout: hide the news panel → saved in settings
  await js(`document.querySelector('[data-panel="news"] [data-hide]').click()`); await wait(700);
  const saved = await hud.webContents.executeJavaScript(`window.nexus.init().then(b => (b.settings.command.layout || []).find(x => x.id === 'news'))`);
  const hiddenNow = await js(`!document.querySelector('[data-panel="news"]')`);
  // edit mode + an answer card + ambient
  await js(`document.getElementById('btnEdit').click()`); await wait(400);
  const editing = await js(`document.body.classList.contains('editing') && !document.getElementById('editBar').hidden && document.getElementById('edDisplay').options.length >= 3
    && document.querySelectorAll('#edPanels .pl').length === 10 && document.querySelectorAll('#edPhone .pl').length === 8 && !document.querySelector('[data-pshow="news"]').checked && document.getElementById('btnEdit').textContent === 'SETTINGS'`);
  // 4.8.2: settings in the Command Center: turn off the phone's music panel; it's saved for N28C
  await js(`(() => { const c = document.querySelector('[data-phshow="music"]'); c.checked = false; c.dispatchEvent(new Event('change', { bubbles: true })); })()`); await wait(500);
  const phoneSaved = await hud.webContents.executeJavaScript(`window.nexus.init().then(b => (b.settings.command.phone || []).find(x => x.id === 'music'))`);
  if (process.env.SHOT) fs.writeFileSync(path.join(process.env.SHOT, 'command-edit.png'), (await w.capturePage()).toPNG());
  // 4.8.1: changing the look reopens a new full-screen window (it used to come back half off the screen)
  await js(`document.getElementById('edStyle').value = 'glass'; document.getElementById('edStyle').dispatchEvent(new Event('change'))`);
  let w2 = null; for (let i = 0; i < 30; i++) { await wait(200); w2 = BrowserWindow.getAllWindows().find(x => !x.isDestroyed() && x !== w && /command\.html/.test(x.webContents.getURL())); if (w2 && w2.isVisible()) break; }
  await wait(600);
  const reopened = !!w2 && w.isDestroyed() && (() => { const b = w2.getBounds(), d = require('electron').screen.getPrimaryDisplay().bounds; return Math.abs(b.x - d.x) <= 2 && Math.abs(b.y - d.y) <= 2 && Math.abs(b.width - d.width) <= 2; })();
  const glass = reopened && await w2.webContents.executeJavaScript(`document.body.classList.contains('glass') && document.getElementById('boot').hidden`);
  const hudHidden = !hud.isVisible();
  if (process.env.SHOT && w2) fs.writeFileSync(path.join(process.env.SHOT, 'command-glass.png'), (await w2.capturePage()).toPNG());
  await w2.webContents.executeJavaScript(`window.nexus.setSettings({ command: { style: 'solid' } })`);
  const jsw = s2 => w2.webContents.executeJavaScript(s2);
  await jsw(`document.getElementById('btnAmbient').click()`); await wait(1400);
  const ambient = await jsw(`document.body.classList.contains('ambient') && !document.getElementById('ambientClock').hidden`);
  await jsw(`document.getElementById('btnAmbient').click()`); await wait(300);
  w2.focus(); w2.webContents.focus();
  w2.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' }); w2.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'Escape' });
  await wait(900);
  const hudBack = hud.isVisible();
  const closed = !find(/command\.html/);
  const out = { dragged, dragSaved, phoneSaved, voiceFirst, typing, woke: /ORBIT/.test(woke || ''), quickShown, fz, reopened, glass, hudHidden, hudBack, sawScan, chat, booting, look, saved, hiddenNow, editing, ambient, closed, full: Math.abs(bounds.width - disp.width) <= 2 && Math.abs(bounds.height - disp.height) <= 2, errs };
  console.log('CCSMOKE', JSON.stringify(out));
  if (!dragged.slot || dragged.first !== 'system' || !dragged.ghostGone || dragSaved?.side !== 'r' || !phoneSaved || phoneSaved.on !== false || !voiceFirst || !typing || !out.woke || quickShown || fz !== 1 || !reopened || !glass || !hudHidden || !hudBack || !sawScan || !/ORBIT/.test(chat?.card || '') || !/code word/.test(chat?.tr || '') || chat.scan || !booting || !look.bootGone || look.panels.length < 9 || !/\d/.test(look.clock) || !/%/.test(look.cpu) || look.goals !== 2 || !look.rem || !look.agent || !(look.orbW > 100)
    || !saved || saved.on !== false || !hiddenNow || !editing || !ambient || !closed || !out.full || errs.length) return fail('checks', out);
  console.log('CCSMOKE OK'); app.exit(0);
});
