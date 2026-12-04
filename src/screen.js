// Screen awareness — only when the user asks. Captures the front window (not Nexus's own), its app name
// and title, and the text in it (read on this Mac by NexusCore's Vision OCR). Nothing is kept except the
// attachment the user sends with a message.
//
// deps: { desktopCapturer, systemPreferences, shell, helper, attachments, platform, excludePids }

// 4.8.4: when Electron's capture comes back empty (it did on macOS 27 after Nexus updated), try the Mac's own
// `screencapture` tool; if that's empty too, macOS has stopped trusting this copy of Nexus (it does that to apps that
// aren't notarized when they update, while the switch in System Settings still looks on). resetPermission() clears the
// stale entry so turning it back on works again.
function createScreen({ desktopCapturer, systemPreferences, shell, helper, attachments, platform = process.platform, excludePids = [process.pid], bundleId = 'com.apojidelegraphics.nexus', execFile = require('child_process').execFile, tmpDir = require('os').tmpdir(), fs = require('fs') }) {
  const permission = () => {
    if (platform !== 'darwin') return 'granted';
    try { return systemPreferences.getMediaAccessStatus('screen'); } catch { return 'unknown'; }
  };
  const openPermission = () => shell.openExternal('x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture');

  async function frontWindow() {
    if (!helper?.available()) return null;
    try {
      const ev = await helper.request({ cmd: 'front_window', id: 'fw-' + Math.random().toString(36).slice(2), exclude: excludePids }, ['result'], 4000);
      return ev.data || null;
    } catch { return null; }
  }

  const run = (cmd, args) => new Promise((res, rej) => execFile(cmd, args, { timeout: 10000 }, (e, out) => e ? rej(e) : res(String(out || ''))));
  async function macCapture(windowId) {
    if (platform !== 'darwin') return null;
    const out = require('path').join(tmpDir, `nexus-shot-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.png`);
    try {
      await run('screencapture', ['-x', '-o', ...(windowId ? ['-l', String(windowId)] : []), out]);
      const buf = fs.readFileSync(out); try { fs.unlinkSync(out); } catch {}
      return buf.length > 2000 ? buf : null;   // a blank or tiny file = not allowed
    } catch { try { fs.unlinkSync(out); } catch {} return null; }
  }
  async function resetPermission() {
    if (platform !== 'darwin') return { ok: false };
    try { await run('tccutil', ['reset', 'ScreenCapture', bundleId]); } catch (e) { return { ok: false, error: e.message }; }
    openPermission();
    return { ok: true };
  }
  const staleError = () => {
    const err = new Error("macOS isn't letting Nexus see your screen, even though Screen Recording may still look on. This happens after an update. Click “Fix it” to reset it, turn Nexus '28 back on in System Settings → Privacy & Security → Screen & System Audio Recording, then reopen Nexus.");
    err.permission = true; err.stale = true; return err;
  };

  // mode: 'window' (front window, default) | 'screen' (whole main display)
  async function capture({ mode = 'window' } = {}) {
    const perm = permission();
    if (perm === 'denied' || perm === 'restricted') {
      const err = new Error("Nexus needs Screen Recording permission to see your screen. Turn on Nexus '28 in System Settings → Privacy & Security → Screen & System Audio Recording, then try again.");
      err.permission = true; throw err;
    }
    const win = mode === 'window' ? await frontWindow() : null;
    const types = win ? ['window'] : ['screen'];
    let src = null;
    try {
      const sources = await desktopCapturer.getSources({ types, thumbnailSize: { width: 1800, height: 1800 }, fetchWindowIcons: false });
      src = win ? sources.find(s => s.id.startsWith(`window:${win.windowId}:`)) : null;
      if (!src) src = (await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 1800, height: 1800 } }))[0];
    } catch { src = null; }
    if (!src || src.thumbnail.isEmpty()) {
      // 4.8.4: Electron came back empty: the Mac's own screenshot tool, then a clear way to fix the permission
      const png = await macCapture(win?.windowId) || (win ? await macCapture(null) : null);
      if (png) {
        const app = win?.app || 'Screen', title = win?.title || '';
        return attachments.fromImage(png, { name: `${app}${title ? ' — ' + title : ''}`.slice(0, 120) + '.png', kind: 'screen', extra: { app, title, mode: win ? 'window' : 'screen' } });
      }
      if (platform === 'darwin') throw staleError();
      const err = new Error("Nexus couldn't capture the screen. Check that screen capture is allowed for Nexus '28, then try again.");
      err.permission = true; throw err;
    }
    const app = win?.app || (src.id.startsWith('screen:') ? 'Screen' : '');
    const title = win?.title || (src.id.startsWith('window:') ? src.name : '');
    const name = `${app || 'Screen'}${title ? ' — ' + title : ''}`.slice(0, 120);
    return attachments.fromImage(src.thumbnail.toPNG(), { name: name + '.png', kind: 'screen', extra: { app, title, mode: win ? 'window' : 'screen' } });
  }

  return { capture, permission, openPermission, frontWindow, resetPermission, macCapture };
}

module.exports = { createScreen };
