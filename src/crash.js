// Nexus '28 4.7.0: crash reports. Errors from the app (main process and windows) go to the Apoji Team, who see them in
// Apoji Admin → Crash reports. What's sent: the app version, the platform, the kind of error, its message and stack,
// where it happened, and a fingerprint so repeats only bump a count. What's never sent: your chats, prompts, keys,
// tokens, emails, file paths with your name, or anything you typed. Settings → General → "Send crash reports" turns it off.
const crypto = require('crypto');

const MAX_PER_RUN = 25;
// scrub anything personal out of a message or stack before it leaves the computer
function scrub(s, max) {
  return String(s ?? '')
    .replace(/(\/Users\/|\/home\/|C:\\\\?Users\\\\?)[^/\\\s'"]+/gi, '$1~')          // your user name in paths
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '<email>')
    .replace(/\b(sk|rk|pk|sb|ghp|gho|xox[abp])[-_][A-Za-z0-9_-]{8,}/g, '<key>')
    .replace(/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{5,}/g, '<token>')   // JWTs
    .replace(/(Bearer|apikey|api_key|token|password|secret)(["'\s:=]+)[^\s"',}]{6,}/gi, '$1$2<hidden>')
    .replace(/\b[0-9a-f]{32,}\b/gi, '<hex>')
    .replace(/https?:\/\/[^\s'")]+\?[^\s'")]*/g, m => m.split('?')[0] + '?…')             // query strings can carry anything
    .slice(0, max);
}
// the same bug gets the same fingerprint: numbers, ids and line/column positions don't count
function fingerprint(kind, message, stack, where) {
  const top = String(stack || '').split('\n').map(l => l.trim()).filter(l => l.startsWith('at ')).slice(0, 3).join('|').replace(/:\d+:\d+/g, '').replace(/\(.*[\\/]/g, '(');
  const msg = String(message || '').replace(/\d+/g, '#').replace(/'[^']*'|"[^"]*"/g, '…').slice(0, 200);
  return crypto.createHash('sha1').update([kind, where, msg, top].join('§')).digest('hex').slice(0, 40);
}

function create({ send, version, platform, enabled = () => true, log = () => {} }) {
  let sent = 0;
  const seen = new Set();
  function report({ kind = 'error', error, message, stack, where = '' } = {}) {
    try {
      if (!enabled()) return false;
      const msg = scrub(message || error?.message || String(error || ''), 500).trim();
      if (!msg || /ResizeObserver loop|Request was cancelled|net::ERR_ABORTED|AbortError/i.test(msg)) return false;   // noise, not bugs
      const st = scrub(stack || error?.stack || '', 4000), w = scrub(where, 120);
      const fp = fingerprint(kind, msg, st, w);
      if (seen.has(fp) || sent >= MAX_PER_RUN) return false;
      seen.add(fp); sent++;
      Promise.resolve(send({ p_app: 'nexus', p_version: version, p_platform: platform, p_kind: kind, p_message: msg, p_stack: st, p_where: w, p_fingerprint: fp }))
        .catch(e => log('crash report not sent', e?.message || e));
      return true;
    } catch { return false; }
  }
  return { report, get sent() { return sent; } };
}

module.exports = { create, scrub, fingerprint, MAX_PER_RUN };
