// 4.5.0 Home Supabase: your chats and Spaces sync through YOUR OWN supabase.com project instead of the Nexus cloud.
// You make a free project, run supabase/home-supabase.sql in its SQL editor once, and paste its URL and anon (or
// publishable) key into Nexus. Nexus makes a long random "home key"; only its hash is kept in your project, and every
// read and write goes through security-definer functions that check it (the tables themselves are closed). Use the same
// home key on your other computers. Signing in to your Nexus account still uses the Nexus cloud.
//   const hs = new HomeSupabase({ url, anon, secret }) · hs.setup() · hs.check() · hs.cloud() (for src/chatsync.js)
'use strict';
const crypto = require('crypto');
const SQL_VERSION = 1;
const newKey = () => 'nxh_' + crypto.randomBytes(24).toString('base64url');

class HomeSupabase {
  constructor({ url = '', anon = '', secret = '' } = {}) {
    this.url = String(url || '').trim().replace(/\/+$/, '').replace(/\/rest\/v1$/, ''); this.anon = String(anon || '').trim(); this.secret = String(secret || '').trim();
  }
  valid() { return /^https:\/\/[a-z0-9-]+\.supabase\.(co|in)$|^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(this.url) && this.anon.length > 20; }
  async rpc(fn, args = {}) {
    if (!this.valid()) throw new Error('Paste your project URL (https://…supabase.co) and its anon key.');
    let r; try { r = await fetch(`${this.url}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: this.anon, Authorization: 'Bearer ' + this.anon, 'Content-Type': 'application/json' }, body: JSON.stringify(args), signal: AbortSignal.timeout(20000) }); }
    catch { throw new Error('Can\'t reach your Supabase project.'); }
    const t = await r.text(); let j; try { j = t ? JSON.parse(t) : null; } catch { j = { message: t }; }
    if (!r.ok) {
      const m = j?.message || j?.hint || `Supabase ${r.status}`;
      if (/Could not find the function|PGRST202|404/.test(m + r.status)) throw Object.assign(new Error('Your project doesn\'t have the Nexus tables yet. Run supabase/home-supabase.sql in its SQL editor.'), { missing: true });
      throw new Error(m.replace(/^.*?ERROR:\s*/, ''));
    }
    return j;
  }
  // first computer: claims the project with a new home key; others: join with the same key
  async setup(secret = this.secret || newKey()) { this.secret = secret; const r = await this.rpc('nexus_home_setup', { p_secret: secret }); return { ...r, secret }; }
  async check() {
    try { const r = await this.rpc('nexus_home_check', { p_secret: this.secret }); return { ok: !!r?.ok, version: r?.version || 0, chats: r?.chats || 0, upToDate: (r?.version || 0) >= SQL_VERSION, missing: r?.ok ? [] : ['home key'] }; }
    catch (e) { return { ok: false, error: e.message, missing: e.missing ? ['nexus_home_docs', 'nexus_home_check', 'nexus_home_get', 'nexus_home_put', 'nexus_home_setup'] : [] }; }
  }
  // the desktop_chats shape for src/chatsync.js
  cloud() {
    const self = this;
    return { get session() { return self.secret && self.valid() ? { user: { id: 'home-supabase' } } : null; },
      rest: async p => { const q = new URLSearchParams(String(p).split('?')[1] || ''); return (await self.rpc('nexus_home_get', { p_secret: self.secret, p_col: 'chats', p_since: (q.get('updated_at') || '').replace(/^gt\./, '') || '1970-01-01T00:00:00Z', p_limit: +q.get('limit') || 200, p_offset: +q.get('offset') || 0 })) || []; },
      write: async (_m, _p, body) => self.rpc('nexus_home_put', { p_secret: self.secret, p_col: 'chats', p_rows: Array.isArray(body) ? body : [body] }) };
  }
}
module.exports = { HomeSupabase, newKey, SQL_VERSION };
