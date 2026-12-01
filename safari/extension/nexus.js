// 4.5.0 Nexus '28 for Safari: hands things to the Nexus app on this Mac through its nexus28:// link (Safari asks the
// first time whether to open Nexus '28). Nothing goes anywhere else.
const NX = {
  url(kind, params) { const q = new URLSearchParams(); for (const [k, v] of Object.entries(params)) if (v) q.set(k, String(v).slice(0, 18000)); return `nexus28://${kind}?${q}`; },
  prompt(action, p, ask = '') {
    const src = `${p.title}\n${p.url}`;
    if (action === 'summarize') return `Summarize this page in a few bullets, then one line on why it matters.\n\n${src}\n\n${p.text}`;
    if (action === 'selection') return `${p.selection}\n\n(From ${p.title} · ${p.url})`;
    return `${ask || 'Help me with this page.'}\n\n${src}\n\n${p.selection ? 'What I selected:\n' + p.selection + '\n\n' : ''}${p.text}`;
  },
  link(action, p, { ask = '', space = '' } = {}) {
    if (action === 'save') return NX.url('save', { title: p.title, url: p.url, text: p.selection || p.text.slice(0, 6000), space: space || 'Saved from Safari' });
    return NX.url('share', { text: NX.prompt(action, p, ask) });
  }
};
if (typeof module !== 'undefined') module.exports = NX;
