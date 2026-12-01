// 4.5.0 Nexus '28 for Safari: the toolbar popup
const api = globalThis.browser || globalThis.chrome;
let page = null, tab = null;
(async () => {
  [tab] = await api.tabs.query({ active: true, currentWindow: true });
  page = { title: tab?.title || '', url: tab?.url || '', selection: '', text: '' };
  try { const [r] = await api.scripting.executeScript({ target: { tabId: tab.id }, files: ['page.js'] }); if (r?.result) page = r.result; }
  catch { document.getElementById('note').textContent = 'Safari doesn\'t let extensions read this page, so only its title and address go to Nexus.'; }
  document.getElementById('where').textContent = page.title;
  document.getElementById('selBtn').disabled = !page.selection;
  document.getElementById('ask').focus();
})();
document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]'); if (!b || !page) return;
  const link = NX.link(b.dataset.a, page, { ask: document.getElementById('ask').value.trim(), space: document.getElementById('space').value.trim() });
  api.tabs.update(tab.id, { url: link }); window.close();
});
document.getElementById('ask').addEventListener('keydown', e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) document.querySelector('[data-a="ask"]').click(); });
