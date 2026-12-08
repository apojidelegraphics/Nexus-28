// Nexus '28 for Safari: right-click menu items (the toolbar button opens popup.html).
// 4.8.5: Ask, Summarize and Explain answer on the page itself (a small Nexus card), with Nexus working in the background.
// If Nexus isn't running, they fall back to the nexus28:// link (which opens the app).
importScripts('nexus.js');
const api = globalThis.browser || globalThis.chrome;
api.runtime.onInstalled.addListener(() => {
  api.contextMenus.create({ id: 'nx-ask', title: "Ask Nexus '28 about this page", contexts: ['page'] });
  api.contextMenus.create({ id: 'nx-sum', title: "Summarize with Nexus '28", contexts: ['page'] });
  api.contextMenus.create({ id: 'nx-sel', title: "Explain with Nexus '28", contexts: ['selection'] });
  api.contextMenus.create({ id: 'nx-save', title: "Save to a Nexus '28 Space", contexts: ['page', 'selection'] });
});
// The card on the page (runs in the page; text only, no HTML from the answer is trusted except our own tiny markdown)
function card(state, html, who) {
  let el = document.getElementById('nexus28-card');
  if (!el) {
    el = document.createElement('div'); el.id = 'nexus28-card';
    el.style.cssText = 'position:fixed;top:16px;right:16px;z-index:2147483647;width:360px;max-height:70vh;overflow:auto;background:#04100b;color:#dcffee;border:1px solid rgba(61,255,160,.4);border-radius:14px;box-shadow:0 18px 40px rgba(0,0,0,.45);font:13px/1.5 -apple-system,system-ui,sans-serif;padding:10px 12px';
    document.documentElement.appendChild(el);
  }
  const head = `<div style="display:flex;align-items:center;gap:8px;margin-bottom:6px"><b style="font:700 10.5px ui-monospace,Menlo,monospace;letter-spacing:.16em;color:#3dffa0">${state === 'busy' ? "NEXUS '28 · THINKING…" : (who || "NEXUS '28")}</b><span style="flex:1"></span><button id="nexus28-x" style="all:unset;cursor:pointer;color:#6fa88e;font-size:14px">✕</button></div>`;
  el.innerHTML = head + (state === 'busy' ? '<div style="color:#6fa88e">Working on it in the background…</div>' : html);
  el.querySelector('#nexus28-x').onclick = () => el.remove();
}
api.contextMenus.onClicked.addListener(async (info, tab) => {
  let p = { title: tab.title, url: tab.url, selection: info.selectionText || '', text: '' };
  try { const [r] = await api.scripting.executeScript({ target: { tabId: tab.id }, files: ['page.js'] }); if (r?.result) p = { ...r.result, selection: info.selectionText || r.result.selection }; } catch { /* a page Safari won't let us read */ }
  const action = { 'nx-ask': 'ask', 'nx-sum': 'summarize', 'nx-sel': 'selection', 'nx-save': 'save' }[info.menuItemId];
  const show = (state, html = '', who = '') => api.scripting.executeScript({ target: { tabId: tab.id }, func: card, args: [state, html, who] }).catch(() => {});
  if (action === 'save') { const r = await NX.save(p, ''); if (r.offline) api.tabs.update(tab.id, { url: NX.link('save', p) }); else show('done', `<p>${r.ok ? 'Saved to ' + String(r.space || 'Nexus').replace(/[<>&]/g, '') + '.' : 'Couldn\'t save.'}</p>`); return; }
  if (action === 'ask') { try { await api.storage.local.set({ nxPending: { action: 'ask', at: Date.now() } }); if (api.action?.openPopup) { await api.action.openPopup(); return; } } catch {} }
  const ping = await NX.ping();
  if (!ping.ok) { api.tabs.update(tab.id, { url: NX.link(action, p) }); return; }
  show('busy');
  const r = await NX.ask(action, p, '');
  if (r.offline) { api.tabs.update(tab.id, { url: NX.link(action, p) }); return; }
  show('done', r.ok ? NX.md(r.text) : `<p style="color:#ff8f9c">${String(r.pair ? 'Click Allow in Nexus to answer here (one time).' : r.error || 'Something went wrong.').replace(/[<>&]/g, '')}</p>`, String(r.agent || "Nexus '28").replace("Nexus '28 ", '').replace(/[<>&"]/g, '').toUpperCase());
});
