// 4.5.0: Settings → Home in the real app: be the home server, pair code, sections render; Hand-off Delegation starts a
// task on its own. NEXUS_HELPER=test/fake-helper.js xvfb-run -a npx electron --no-sandbox test/home-smoke.js (SHOT=dir)
const { app, BrowserWindow } = require('electron');
const path = require('path'), fs = require('fs');
const dir = path.join(require('os').tmpdir(), 'nexus-homesmoke');
fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify({ onboarded: true, seenWhatsNew: '9.9.9', termsSeen: '9.9', home: { role: 'off', port: 0 } }));
app.setPath('userData', dir); process.env.NEXUS_KEEP_USERDATA = '1';
app.commandLine.appendSwitch('password-store', 'basic');
const wait = ms => new Promise(r => setTimeout(r, ms));
const find = re => BrowserWindow.getAllWindows().find(w => !w.isDestroyed() && re.test(w.webContents.getURL()));
const fail = (why, x) => { console.log('HOMESMOKE FAIL ' + why, JSON.stringify(x || {})); app.exit(1); };
app.whenReady().then(async () => {
  const { safeStorage } = require('electron'); if (!safeStorage.isEncryptionAvailable() && safeStorage.setUsePlainTextEncryption) safeStorage.setUsePlainTextEncryption(true);
  require('../main.js');
  await wait(5000);
  const hud = find(/index\.html/); if (!hud) return fail('no hud');
  hud.setSize(1000, 760); hud.show();
  const js = c => hud.webContents.executeJavaScript(c);
  const role = await js(`window.nexus.home.role({ role: 'server' })`);
  if (!role.server?.running) return fail('server', role);
  const code = await js(`window.nexus.home.code({})`);
  await js(`window.NexusHome.open('server'); document.querySelector('[data-tab="home"]') && window.NexusSettings ? 0 : 0`);
  await js(`(document.getElementById('btnSettings') || document.querySelector('[data-open-settings]'))?.click()`);
  await wait(600);
  await js(`document.querySelector('#tabs [data-tab="home"]').click()`);
  await wait(1500);
  const ui = await js(`({ nav: document.querySelectorAll('#tab-home .hm-nav button').length, server: !!document.querySelector('#tab-home .hm-code'), text: document.getElementById('tab-home').innerText.slice(0, 400) })`);
  if (process.env.SHOT) fs.writeFileSync(path.join(process.env.SHOT, 'home-server.png'), (await hud.capturePage()).toPNG());
  // each section draws without an error
  const secs = {};
  for (const s of ['models', 'agents', 'backups', 'family', 'sb', 'smart']) { await js(`document.querySelector('#tab-home [data-sec="${s}"]').click()`); await wait(900); secs[s] = await js(`({ err: !!document.querySelector('#tab-home .note.err'), len: document.getElementById('tab-home').innerText.length })`); if (process.env.SHOT && ['family', 'agents', 'backups'].includes(s)) fs.writeFileSync(path.join(process.env.SHOT, 'home-' + s + '.png'), (await hud.capturePage()).toPNG()); }
  // the family hub works end to end through the app's own server
  const fam = await js(`window.nexus.home.familyOp({ kind: 'chores', op: 'add', item: { text: 'Feed the cat', who: 'Sam' } })`);
  const backup = await js(`window.nexus.home.backupNow({})`);
  // Hand-off Delegation
  const ho = await js(`window.nexus.agentTasks.handoff({ on: true, range: 'short' })`);
  await wait(800);
  const list = await js(`window.nexus.agentTasks.list()`);
  const handed = list.tasks.filter(t => t.source === 'handoff').length;
  const tw = find(/tasks\.html/);
  if (tw && process.env.SHOT) { await tw.webContents.executeJavaScript(`document.getElementById('hoBtn').click()`); await wait(900); fs.writeFileSync(path.join(process.env.SHOT, 'tasks-handoff.png'), (await tw.webContents.capturePage()).toPNG()); }
  await js(`window.nexus.agentTasks.handoff({ on: false })`); await js(`window.nexus.agentTasks.stopAll()`);
  const off = await js(`window.nexus.home.role({ role: 'off' })`);
  console.log('HOMESMOKE', JSON.stringify({ code: code.code?.length, ui: { nav: ui.nav, server: ui.server }, secs, fam: fam.family?.chores?.length, backup: { ok: backup.ok, to: backup.to, error: backup.error }, ho: ho.handoff, started: !!ho.started, handed, off: off.role }));
  if (code.code?.length !== 6 || ui.nav !== 7 || !ui.server || Object.values(secs).some(s => s.err || s.len < 80) || fam.family?.chores?.length !== 1 || !backup.ok || !ho.started || !handed || off.role !== 'off') return fail('checks', { ui, secs, backup });
  console.log('HOMESMOKE OK'); app.exit(0);
});
