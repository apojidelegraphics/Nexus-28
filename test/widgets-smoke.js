// 4.0.6: desktop widgets keep their spot across a restart. Run twice: PHASE=1 moves, PHASE=2 checks.
// NEXUS_HELPER=test/fake-helper.js xvfb-run -a npx electron --no-sandbox test/widgets-smoke.js
const { app, BrowserWindow } = require('electron');
const path = require('path'), fs = require('fs');
const dir = path.join(require('os').tmpdir(), 'nexus-wsmoke');
const phase = process.env.PHASE || '1';
if (phase === '1') { fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify({ onboarded: true, deskWidgets: { on: true, items: ['streak', 'clock'] } })); }
app.setPath('userData', dir); process.env.NEXUS_KEEP_USERDATA = '1';
app.commandLine.appendSwitch('password-store', 'basic');
const wait = ms => new Promise(r => setTimeout(r, ms));
const widgets = () => BrowserWindow.getAllWindows().filter(w => !w.isDestroyed() && /deskwidgets\.html\?k=/.test(w.webContents.getURL()));
const key = w => new URL(w.webContents.getURL()).searchParams.get('k');
app.whenReady().then(async () => {
  const { safeStorage } = require('electron'); if (!safeStorage.isEncryptionAvailable() && safeStorage.setUsePlainTextEncryption) safeStorage.setUsePlainTextEncryption(true);
  require('../main.js');
  await wait(4500);
  const ws = widgets(); const out = {};
  for (const w of ws) out[key(w)] = w.getBounds();
  if (phase === '1') {
    const s = ws.find(w => key(w) === 'streak');
    // a drag on a Mac: lots of 'move's while the mouse goes, then one 'moved'
    for (let i = 1; i <= 10; i++) { s.setPosition(100 + i * 10, 200 + i * 7); await wait(30); }
    s.emit('moved'); await wait(1200);
    // and one that gets no window events at all (what a Mac drag sometimes did): the 2-second check still saves it
    const c = ws.find(w => key(w) === 'clock'); c.removeAllListeners('move'); c.removeAllListeners('moved');
    c.setPosition(420, 330); await wait(2600);
    const saved = JSON.parse(fs.readFileSync(path.join(dir, 'settings.json'), 'utf8')).deskWidgets;
    console.log('WSMOKE1', JSON.stringify({ now: s.getBounds(), saved: saved.spots }));
    if (saved.spots.streak?.x !== 200 || saved.spots.clock?.x !== 420) { console.log('WSMOKE FAIL save'); app.exit(1); }
  } else {
    console.log('WSMOKE2', JSON.stringify(out));
    if (out.streak?.x !== 200 || out.streak?.y !== 270 || out.clock?.x !== 420 || out.clock?.y !== 330) { console.log('WSMOKE FAIL reopen'); app.exit(1); }
    // 4.4.3: streak on top, clock right under it. The streak grows (a longer song name, a new frame): its top stays,
    // the clock slides down under it; it shrinks back: the clock goes back up. Nothing of that is saved.
    const st = ws.find(w => key(w) === 'streak'), ck = ws.find(w => key(w) === 'clock');
    st.setPosition(900, 400); await wait(2600); ck.setPosition(900, 400 + st.getBounds().height + 8); await wait(2600);
    const before = { st: st.getBounds(), ck: ck.getBounds() }, spots0 = JSON.parse(fs.readFileSync(path.join(dir, 'settings.json'), 'utf8')).deskWidgets.spots;
    require('electron').ipcMain.emit('deskw:size', { sender: st.webContents }, before.st.height - 4 + 60);   // its content got 60px taller
    await wait(700);
    const after = { st: st.getBounds(), ck: ck.getBounds() };
    st.emit('moved'); ck.emit('moved'); await wait(900);   // a late 'moved' from the system must not save the slid spot
    require('electron').ipcMain.emit('deskw:size', { sender: st.webContents }, before.st.height - 4);   // and back
    await wait(700);
    const back0 = { st: st.getBounds(), ck: ck.getBounds() }, spots1 = JSON.parse(fs.readFileSync(path.join(dir, 'settings.json'), 'utf8')).deskWidgets.spots;
    console.log('WSMOKE3', JSON.stringify({ before, after, back0, saved: [spots0.clock, spots1.clock] }));
    if (after.st.y !== before.st.y || after.st.height !== before.st.height + 60 || after.ck.y !== before.ck.y + 60 || back0.ck.y !== before.ck.y || back0.st.y !== before.st.y || spots1.clock.y !== spots0.clock.y || spots1.streak.y !== spots0.streak.y) { console.log('WSMOKE FAIL grow'); app.exit(1); }
    // 4.2.1: sleep → the system moves and stretches widgets → wake: nothing of that is saved, and they go back
    const { powerMonitor } = require('electron');
    const keep = JSON.parse(fs.readFileSync(path.join(dir, 'settings.json'), 'utf8')).deskWidgets.spots;
    powerMonitor.emit('suspend'); await wait(200);
    ck.setBounds({ x: 40, y: 700, width: 640, height: 89 }); st.setPosition(600, 300); await wait(2600);   // what macOS did
    const during = JSON.parse(fs.readFileSync(path.join(dir, 'settings.json'), 'utf8')).deskWidgets.spots;
    powerMonitor.emit('resume'); await wait(4500);
    const back = { st: st.getBounds(), ck: ck.getBounds() };
    console.log('WSMOKE4', JSON.stringify({ keep: { st: keep.streak, ck: keep.clock }, during: { st: during.streak, ck: during.clock }, back }));
    if (during.clock.x !== keep.clock.x || during.streak.x !== keep.streak.x) { console.log('WSMOKE FAIL saved a system move'); app.exit(1); }
    if (back.ck.width !== 260 || back.ck.x !== keep.clock.x || back.ck.y !== keep.clock.y || back.st.x !== keep.streak.x || back.st.y !== keep.streak.y) { console.log('WSMOKE FAIL not put back'); app.exit(1); }
    console.log('WSMOKE OK');
  }
  app.exit(0);
});
