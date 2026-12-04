// 4.8.3 "Hey {agent}": besides "Hey Nexus", saying an agent's name wakes Nexus and switches to that agent
// ("Hey Paragon", "Hey Lyte"…). Speech recognition often hears names as other words, so each one has sound-alikes.
// Axiom is the hardest ("action", "access 'em"…): it gets the most, but only ones unlikely in normal talk.
'use strict';
const SOUNDS = {
  paragon: ['paragon', 'para gone', 'paragone', 'parragon'],
  neodela: ['neodela', 'neo dela', 'neo della', 'nio dela', 'neo delta', 'neodella'],
  lyte: ['lyte', 'lite', 'light'],
  flash: ['flash'],
  solis: ['solis', 'solace', 'so lis', 'solus'],
  axiom: ['axiom', 'axium', 'axiem', 'axion', 'aksiom', 'axe iom']
};
const clean = w => String(w || '').toLowerCase().replace(/[^a-z ]+/g, ' ').replace(/\s+/g, ' ').trim();
// [{ id, words }] for the agents you can call: the core ones (with sound-alikes) and your own agents (their handle and
// name, if they're a word or two). Axiom only when it's available to you.
function agentWords(personas = []) {
  const out = [];
  for (const p of personas) {
    if (!p?.id || p.legacy) continue;
    const words = new Set([...(SOUNDS[p.id] || []), clean(p.handle), ...(p.custom || /^my-/.test(p.id) ? [clean(p.name)] : [])].filter(w => w && w.length >= 3 && w.split(' ').length <= 2 && w !== 'nexus'));
    if (words.size) out.push({ id: p.id, words: [...words] });
  }
  return out;
}
const allWords = list => [...new Set(list.flatMap(a => a.words))].slice(0, 40);
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const HEY = '(?:hey|hi|hay|ok|okay|yo)';
// which agent was called in what the listener heard ("hey paragon what's up" → 'paragon'); null for "Hey Nexus".
// 4.8.4: with "just the name" on (Settings → Voice → Wake word), a name that starts what you say counts too
// ("Paragon, what's the weather?"), only at the very start so talking about Flash or the light doesn't wake it.
function agentFrom(text, list, { bare = false } = {}) {
  const t = ' ' + clean(text) + ' ';
  for (const a of list) for (const w of a.words) if (new RegExp(`\\b${HEY}\\s+${esc(w)}\\b`).test(t)) return a.id;
  if (bare) { const s0 = clean(text); for (const a of list) for (const w of a.words) if (bareOk(w) && new RegExp(`^${esc(w)}\\b`).test(s0)) return a.id; }
  return null;
}
// everyday words that are only sound-alikes ("light", "solace") don't count on their own: those need "Hey"
const COMMON = new Set(['light', 'lite', 'solace', 'solus', 'axion', 'para gone']);
const bareOk = w => !COMMON.has(w);
// Windows listens with Nexus speech and checks the words itself: one pattern for "Hey Nexus" and every agent
function wakeRegex(list, { bare = false } = {}) {
  const names = ['nexus', 'nexes', 'nexis', 'necks us', 'next us', 'lexus', ...allWords(list)].map(esc).join('|');
  const solo = bareWords(list).map(esc).join('|');
  return new RegExp(`\\b(?:hey|hi|hay|a|ok|okay)[\\s,.!-]*(?:${names})\\b${bare && solo ? `|^\\W*(?:${solo})\\b` : ''}`, 'i');
}
// the names that may wake Nexus on their own (start of what you say, "just the name" on)
const bareWords = list => allWords(list).filter(bareOk);
// what's left after the wake phrase ("Hey Lyte, what's the time" → "what's the time")
function afterWake(text, list) {
  const names = ['nexus', 'nexes', 'nexis', 'necks us', 'next us', 'lexus', ...allWords(list)].map(esc).join('|');
  const t = String(text || ''), r = t.replace(new RegExp(`^.*?\\b(?:hey|hi|hay|a|ok|okay)[\\s,.!-]*(?:${names})\\b[\\s,.!?-]*`, 'i'), '').trim();
  if (r !== t.trim()) return r;
  const solo = ['nexus', 'nexes', 'nexis', ...bareWords(list)].map(esc).join('|');   // "Paragon, what's the time" → "what's the time"
  return t.replace(new RegExp(`^\\W*(?:${solo})\\b[\\s,.!?-]*`, 'i'), '').trim();
}
module.exports = { SOUNDS, agentWords, allWords, bareWords, agentFrom, wakeRegex, afterWake };
