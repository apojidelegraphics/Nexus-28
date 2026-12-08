// Nexus '28 for Safari: the toolbar popup. 4.8.5: answers show right here (Nexus works in the background);
// only if Nexus isn't running does it fall back to opening the app.
const api = globalThis.browser || globalThis.chrome;
const $ = id => document.getElementById(id);
let page = null, tab = null, last = { text: '', convId: '' }, busy = false;
const note = (t, err) => { $('note').textContent = t; $('note').classList.toggle('err', !!err); };
(async () => {
  [tab] = await api.tabs.query({ active: true, currentWindow: true });
  page = { title: tab?.title || '', url: tab?.url || '', selection: '', text: '' };
  try { const [r] = await api.scripting.executeScript({ target: { tabId: tab.id }, files: ['page.js'] }); if (r?.result) page = r.result; }
  catch { note('Safari doesn\'t let extensions read this page, so only its title and address go to Nexus.'); }
  $('where').textContent = page.title;
  $('selBtn').disabled = !page.selection;
  $('ask').focus();
  const p = await NX.ping();
  $('dot').className = 'dot ' + (p.ok ? 'on' : 'off');
  $('dot').title = p.ok ? `Nexus ${p.version || ''} is running${p.paired ? '' : ' (it will ask you to allow this once)'}` : 'Nexus isn\'t running: buttons will open the app instead';
  if (!p.ok) note('Nexus isn\'t running, so the buttons open the app.');
  // 4.8.5: something from the right-click menu is waiting
  try { const st = await api.storage?.local.get('nxPending'); if (st?.nxPending && Date.now() - st.nxPending.at < 60000) { await api.storage.local.remove('nxPending'); run(st.nxPending.action, st.nxPending.ask || ''); } } catch {}
})();

async function run(action, ask = '') {
  if (!page || busy) return;
  if (action === 'save') {
    const r = await NX.save(page, $('space').value.trim());
    if (r.offline) { api.tabs.update(tab.id, { url: NX.link('save', page, { space: $('space').value.trim() }) }); return window.close(); }
    return note(r.ok ? `Saved to ${r.space}.` : (r.error || 'Couldn\'t save.'), !r.ok);
  }
  busy = true; document.body.classList.add('busy');
  $('answer').hidden = false; $('aWho').textContent = 'THINKING…'; $('aBody').innerHTML = '<div class="dots"><i></i><i></i><i></i></div>'; note('Nexus is working on it in the background.');
  const r = await NX.ask(action, page, ask);
  busy = false; document.body.classList.remove('busy');
  if (r.offline) {   // Nexus isn't running: the old way (opens the app)
    $('answer').hidden = true;
    api.tabs.update(tab.id, { url: NX.link(action === 'selection' ? 'selection' : action, page, { ask }) }); return window.close();
  }
  if (!r.ok) { $('aWho').textContent = 'NEXUS'; $('aBody').innerHTML = ''; return note(r.pair ? 'Click Allow in Nexus to answer here (one time).' : (r.error || 'Something went wrong.'), true); }
  last = { text: r.text || '', convId: r.convId || '' };
  $('aWho').textContent = String(r.agent || 'Nexus').replace("Nexus '28 ", '').toUpperCase();
  $('aBody').innerHTML = NX.md(r.text) || '<p>(no reply)</p>';
  note('Saved in Nexus under the "From Safari" Space.');
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]'); if (b) return run(b.dataset.a, $('ask').value.trim());
  if (e.target.id === 'aCopy') { navigator.clipboard.writeText(last.text).then(() => { e.target.textContent = 'Copied'; setTimeout(() => { e.target.textContent = 'Copy'; }, 1200); }).catch(() => {}); }
  if (e.target.id === 'aOpen') { NX.call('/safari/open', { convId: last.convId }).then(r => { if (r.offline) api.tabs.update(tab.id, { url: 'nexus28://open' }); window.close(); }); }
});
document.getElementById('ask').addEventListener('keydown', e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey || !e.shiftKey)) { e.preventDefault(); run('ask', $('ask').value.trim()); } });
