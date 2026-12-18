// Screenshots of the main windows for the look pass. SHOT=dir xvfb-run -a npx electron --no-sandbox test/look-shot.js
const { app, BrowserWindow } = require('electron');
const path = require('path'), fs = require('fs');
const dir = path.join(require('os').tmpdir(), 'nexus-lookshot');
fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
const extra = process.env.LOOK_SETTINGS ? JSON.parse(process.env.LOOK_SETTINGS) : {};
fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify({ onboarded: true, seenWhatsNew: '9.9.9', termsSeen: '9.9', ...extra }));
app.setPath('userData', dir); process.env.NEXUS_KEEP_USERDATA = '1';
app.commandLine.appendSwitch('password-store', 'basic');
const wait = ms => new Promise(r => setTimeout(r, ms));
const out = process.env.SHOT || '/tmp';
const find = re => BrowserWindow.getAllWindows().find(w => !w.isDestroyed() && re.test(w.webContents.getURL()));
app.whenReady().then(async () => {
  const { safeStorage } = require('electron'); if (!safeStorage.isEncryptionAvailable() && safeStorage.setUsePlainTextEncryption) safeStorage.setUsePlainTextEncryption(true);
  require('../main.js');
  await wait(5000);
  const hud = find(/index\.html/); if (!hud) { console.log('no hud'); app.exit(1); }
  hud.setSize(1200, 800); hud.show(); await wait(800);
  const js = c => hud.webContents.executeJavaScript(c).catch(e => String(e));
  const shot = async (w, n) => fs.writeFileSync(path.join(out, n + '.png'), (await w.capturePage()).toPNG());
  // a short sample conversation drawn straight into the feed (no model call)
  await js(`(() => { const f = document.getElementById('feed'); if (!f || !window.NexusView) return 'nofeed';
    try { const v = window.NexusView; const add = (role, text) => { const d = document.createElement('div'); d.className = 'msg ' + role; d.innerHTML = '<div class="who">' + (role === 'user' ? 'YOU' : 'NEODELA') + '</div><div class="body">' + window.NexusMarkdown.render(text) + '</div>'; f.appendChild(d); };
      add('user', 'Can you turn the 4.9.0 plan into a launch-day checklist? Keep it short.');
      add('assistant', "Here's launch day, **in four steps**:\\n\\n1. Green CI on \`main\`\\n2. Bump to 4.9.0\\n3. Tag and let Actions build\\n4. Publish the Apoji News article\\n\\nWant me to start a **Mission** so Flash checks CI every hour?");
      return 'ok'; } catch (e) { return String(e); } })()`).then(r => console.log('sample', r));
  await wait(600); await shot(hud, 'hud');
  await js(`document.getElementById('btnSettings').click()`); await wait(1200); await shot(hud, 'settings');
  await js(`document.querySelector('#tabs [data-tab="appearance"], #tabs [data-tab="general"]')?.click()`); await wait(800); await shot(hud, 'settings-general');
  await js(`document.querySelector('#tabs [data-tab="knowledge"]')?.click()`); await wait(1500); await shot(hud, 'settings-knowledge');
  await js(`document.querySelector('#tabs [data-tab="profile"]')?.click()`); await wait(1200); await js(`[...document.querySelectorAll('#tab-profile button, #tab-profile .chip')].find(b => /themes/i.test(b.textContent))?.click()`); await wait(900); await js(`document.getElementById('lookBox')?.scrollIntoView()`); await wait(300); await shot(hud, 'settings-look');
  await js(`document.querySelector('.settings .close, #btnSettingsClose, [data-close-settings]')?.click(); document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))`); await wait(500);
  await js(`document.getElementById('agentBtn').click()`); await wait(600); await shot(hud, 'agent-menu');
  await js(`document.body.click(); document.getElementById('actMenu').hidden = false`); await wait(500); await shot(hud, 'act-menu');
  console.log('LOOKSHOT DONE'); app.exit(0);
});
