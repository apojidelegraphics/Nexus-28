// 4.5.0 Nexus '28 for Safari: right-click menu items (the toolbar button opens popup.html)
importScripts('nexus.js');
const api = globalThis.browser || globalThis.chrome;
api.runtime.onInstalled.addListener(() => {
  api.contextMenus.create({ id: 'nx-ask', title: "Ask Nexus '28 about this page", contexts: ['page'] });
  api.contextMenus.create({ id: 'nx-sum', title: "Summarize with Nexus '28", contexts: ['page'] });
  api.contextMenus.create({ id: 'nx-sel', title: "Send to Nexus '28", contexts: ['selection'] });
  api.contextMenus.create({ id: 'nx-save', title: "Save to a Nexus '28 Space", contexts: ['page', 'selection'] });
});
api.contextMenus.onClicked.addListener(async (info, tab) => {
  let p = { title: tab.title, url: tab.url, selection: info.selectionText || '', text: '' };
  try { const [r] = await api.scripting.executeScript({ target: { tabId: tab.id }, files: ['page.js'] }); if (r?.result) p = { ...r.result, selection: info.selectionText || r.result.selection }; } catch { /* a page Safari won't let us read */ }
  const action = { 'nx-ask': 'ask', 'nx-sum': 'summarize', 'nx-sel': 'selection', 'nx-save': 'save' }[info.menuItemId];
  api.tabs.update(tab.id, { url: NX.link(action, p) });
});
