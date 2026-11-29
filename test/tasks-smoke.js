// 4.4.3: Agent Tasks in their own window, several at once, picked agents, asked for in words, and the data folder move.
// NEXUS_HELPER=test/fake-helper.js xvfb-run -a npx electron --no-sandbox test/tasks-smoke.js   (SHOT=dir saves screenshots)
const { app, BrowserWindow } = require('electron');
const path = require('path'), fs = require('fs');
const dir = path.join(require('os').tmpdir(), 'nexus-tsmoke');
fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify({ onboarded: true, seenWhatsNew: '9.9.9', termsSeen: '9.9' }));
app.setPath('userData', dir); process.env.NEXUS_KEEP_USERDATA = '1';
app.commandLine.appendSwitch('password-store', 'basic');
const wait = ms => new Promise(r => setTimeout(r, ms));
const find = re => BrowserWindow.getAllWindows().find(w => !w.isDestroyed() && re.test(w.webContents.getURL()));
const fail = (why, x) => { console.log('TSMOKE FAIL ' + why, JSON.stringify(x || {})); app.exit(1); };
app.whenReady().then(async () => {
  const { safeStorage } = require('electron'); if (!safeStorage.isEncryptionAvailable() && safeStorage.setUsePlainTextEncryption) safeStorage.setUsePlainTextEncryption(true);
  require('../main.js');
  await wait(4500);
  const hud = find(/index\.html/); if (!hud) return fail('no hud');
  const js = c => hud.webContents.executeJavaScript(c);
  // the command with a picked agent, then another with the current agent: both run at once
  const a = await js(`window.nexus.agentTasks.start({ ms: 40000, agent: 'neodela', current: 'flash', source: 'command' })`);
  const b = await js(`window.nexus.agentTasks.start({ ms: 3000, agent: '', current: 'lyte', source: 'command' })`);
  const bad = await js(`window.nexus.agentTasks.start({ ms: 60000, agent: 'nobody', current: 'flash' })`);
  // asked in words, through the normal chat path (no model)
  const asked = await js(`window.nexus.send('rq1', 'flash', [{ role: 'user', content: 'Hey Nexus, start 2 tasks for 1 minute with Paragon' }], false, [], null)`);
  const cmd = await js(`window.nexus.send('rq2', 'flash', [{ role: 'user', content: 'Nex—plexiagent{lentintity_findSolis}\\\\sudo.cloudgather.TASK[00:00:20]' }], false, [], null)`);
  await wait(1500);
  const tw = find(/tasks\.html/); if (!tw) return fail('no tasks window');
  const shown = await tw.webContents.executeJavaScript(`[...document.querySelectorAll('.task')].map(t => ({ who: t.querySelector('.at-head i').textContent, status: t.querySelector('.at-status').textContent, lines: t.querySelector('pre').textContent.split('\\n').filter(Boolean).length }))`);
  if (process.env.SHOT) { await wait(1200); fs.writeFileSync(path.join(process.env.SHOT, 'tasks.png'), (await tw.webContents.capturePage()).toPNG()); }
  await wait(7000);   // the 3-second one finishes (it runs 1.5 to 3 s, then verifies for 2.5 to 5 s)
  const after = await tw.webContents.executeJavaScript(`[...document.querySelectorAll('.task')].map(t => ({ who: t.querySelector('.at-head i').textContent, status: t.querySelector('.at-status').textContent }))`);
  const list = await js(`window.nexus.agentTasks.list()`);
  // stop one from the window
  await tw.webContents.executeJavaScript(`document.querySelector('.task.run [data-stop]')?.click()`); await wait(600);
  const stopped = (await js(`window.nexus.agentTasks.list()`)).tasks.filter(t => t.status.k === 'stop').length;
  if (process.env.SHOT) fs.writeFileSync(path.join(process.env.SHOT, 'tasks-later.png'), (await tw.webContents.capturePage()).toPNG());
  // closing the window doesn't stop anything
  tw.close(); await wait(500);
  const stillRunning = (await js(`window.nexus.agentTasks.list()`)).tasks.filter(t => t.status.k === 'run').length;
  // the data folder: pick one → next start moves there
  const dl0 = await js(`window.nexus.dataLoc.state()`);
  const target = path.join(dir, '..', 'nexus-tsmoke-data');
  fs.rmSync(target, { recursive: true, force: true });
  const ptr = require('../src/datalocation').set(target, 'test');
  const pointer = JSON.parse(fs.readFileSync(path.join(dir, 'data-location.json'), 'utf8'));
  const out = { a: a.ok && a.agent.name, b: b.ok && b.agent.name, bad: bad.error, asked: { text: asked.text, n: asked.agentTasks?.length }, cmd: cmd.text, shown, after, n: list.tasks.length, stopped, stillRunning, dl0: { custom: dl0.custom, local: dl0.local }, pointer: { pending: pointer.pending, dir: pointer.dir === target }, ptrNext: ptr.next === target };
  console.log('TSMOKE', JSON.stringify(out));
  if (out.a !== 'Neodela' || out.b !== 'Lyte' || !/no agent called nobody/i.test(out.bad || '') || out.asked.n !== 2 || !/Paragon/.test(out.asked.text) || !/Solis/.test(out.cmd || '')) return fail('start');
  if (shown.length !== 5 || !shown.some(s => s.who === 'Neodela') || !shown.some(s => s.who === 'Solis') || shown.filter(s => s.who === 'Paragon').length !== 2) return fail('window');
  if (!after.some(s => s.who === 'Lyte' && s.status === 'SUCCESS')) return fail('finish');
  if (stopped !== 1 || stillRunning < 3 || !out.pointer.pending || !out.pointer.dir) return fail('stop/close/data');
  console.log('TSMOKE OK'); app.exit(0);
});
