// 4.4.4: the Hacker Typer window opens, types code on key presses, shows ACCESS GRANTED, and Esc closes it.
// NEXUS_HELPER=test/fake-helper.js xvfb-run -a npx electron --no-sandbox test/hacker-smoke.js   (SHOT=dir saves a screenshot)
const { app, BrowserWindow } = require('electron');
const path = require('path'), fs = require('fs');
const dir = path.join(require('os').tmpdir(), 'nexus-hksmoke');
fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify({ onboarded: true, seenWhatsNew: '9.9.9', termsSeen: '9.9' }));
app.setPath('userData', dir); process.env.NEXUS_KEEP_USERDATA = '1';
app.commandLine.appendSwitch('password-store', 'basic');
const wait = ms => new Promise(r => setTimeout(r, ms));
const find = re => BrowserWindow.getAllWindows().find(w => !w.isDestroyed() && re.test(w.webContents.getURL()));
const fail = (why, x) => { console.log('HKSMOKE FAIL ' + why, JSON.stringify(x || {})); app.exit(1); };
app.whenReady().then(async () => {
  const { safeStorage } = require('electron'); if (!safeStorage.isEncryptionAvailable() && safeStorage.setUsePlainTextEncryption) safeStorage.setUsePlainTextEncryption(true);
  require('../main.js');
  await wait(4500);
  const hud = find(/index\.html/); if (!hud) return fail('no hud');
  await hud.webContents.executeJavaScript(`window.nexus.hacker.open()`);
  await wait(1500);
  const w = find(/hacker\.html/); if (!w) return fail('no hacker window');
  w.focus(); w.webContents.focus();
  const key = k => { w.webContents.sendInputEvent({ type: 'keyDown', keyCode: k }); w.webContents.sendInputEvent({ type: 'keyUp', keyCode: k }); };
  for (let i = 0; i < 40; i++) key('a');
  await wait(300);
  const typed = await w.webContents.executeJavaScript(`document.getElementById('out').textContent.length`);
  for (let i = 0; i < 3; i++) { key('Alt'); await wait(80); }
  await wait(300);
  const pop = await w.webContents.executeJavaScript(`({ shown: !document.getElementById('pop').hidden, text: document.getElementById('pop').textContent, dots: document.querySelectorAll('#agents button').length })`);
  // 4.5.0: open a port, the monitor, a command, the theme
  const ports = await w.webContents.executeJavaScript(`(async () => { document.getElementById('pop').hidden = true; await NexusTerminal.run('monitor'); await NexusTerminal.run('open', '2828'); await NexusTerminal.run('scan', 'sector28.lentos.net'); return { open: [...NexusTerminal.openPorts], mon: !document.getElementById('mon').hidden, text: document.getElementById('out').textContent.includes('PORT 2828/plexi-uplink OPEN'), hk: getComputedStyle(document.documentElement).getPropertyValue('--hk').trim(), accent: getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() }; })()`);
  for (let i = 0; i < 30; i++) key('a');
  await wait(1200);
  if (process.env.SHOT) fs.writeFileSync(path.join(process.env.SHOT, 'hacker.png'), (await w.capturePage()).toPNG());
  key('Escape'); key('Escape');
  await wait(800);
  const closed = !find(/hacker\.html/);
  console.log('HKSMOKE', JSON.stringify({ typed, pop, ports, closed }));
  if (typed < 100 || !pop.shown || !/ACCESS GRANTED/.test(pop.text) || pop.dots || !ports.open.includes(2828) || !ports.mon || !ports.text || !ports.accent || !closed) return fail('checks', { typed, pop, ports, closed });
  console.log('HKSMOKE OK'); app.exit(0);
});
