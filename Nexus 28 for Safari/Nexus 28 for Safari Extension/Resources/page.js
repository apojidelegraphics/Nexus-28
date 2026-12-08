// 4.5.0 Nexus '28 for Safari: what's on the page. Runs in the page only when you open the extension (activeTab).
(() => {
  const sel = String(window.getSelection?.() || '').trim();
  const main = document.querySelector('article, main, [role="main"]') || document.body;
  const text = (main?.innerText || '').replace(/\n{3,}/g, '\n\n').trim();
  return { title: document.title || location.hostname, url: location.href, selection: sel.slice(0, 8000), text: text.slice(0, 12000) };
})();
