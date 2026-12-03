// Nexus '28 4.6.0 (4.7.0: signed-in readers get more): Apoji News (Supabase Edge Function "news").
//   GET  ?rss=1  → one RSS feed: published articles + Nexus '28 updates (release notes)
//   POST { action: 'gladius', mode: 'single'|'all', task, slug?|update?, messages: [{ role, content }] }
//        → Gladius o28 answers (text/event-stream), on the free Nexus key with free models only. The key never reaches
//          the page. Prompts and the daily limit come from public.ai_prompts (Apoji Admin → Gladius & Monra); 55 a day by
//          default, counted per person (a signed-in Nexus account, otherwise a hash of the network address).
// Deploy: supabase functions deploy news --no-verify-jwt
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';

const URL_ = Deno.env.get('SUPABASE_URL')!, SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const SITE = 'https://apojidelegraphics.github.io/Nexus-28/news/';
const ORIGINS = ['https://apojidelegraphics.github.io', 'http://localhost:8080', 'http://127.0.0.1:8080'];
const cors = (req: Request) => { const o = req.headers.get('Origin') || ''; return { 'Access-Control-Allow-Origin': ORIGINS.includes(o) ? o : ORIGINS[0], Vary: 'Origin', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Expose-Headers': 'X-Gladius-Left' }; };
const strip = (s: string) => String(s || '').replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<\/(p|h\d|li|div|br)>/gi, '\n').replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
const x = (s: string) => String(s ?? '').replace(/[<>&'"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[c]!));
const DEFAULTS: Record<string, string> = {
  gladius_single: "Act as Gladius o28, the news analysis AI for Apoji News. Analyze the single article provided: key insights, context and takeaways, in clear Markdown. Keep it concise.",
  gladius_all: "Act as Gladius o28 in All Articles Intelligence mode. Synthesize themes, trends and connections across the whole Apoji News archive. Use Markdown; keep it clear and focused.",
  gladius_chronos: "You are Gladius o28 in Chronos Tacticus mode. Reconstruct events with sharper causal insight, simulate 'what-if' scenarios, and give a vivid narrative account of key turning points and alternative outcomes.",
  gladius_legio: "You are Gladius o28 in Legio Archivum mode. Organise the material into intuitive frameworks: eras, topics and clusters, and show how the knowledge connects.",
  gladius_senatus: "You are Gladius o28 in Senatus Sapiens mode. Draw lessons for today's challenges: strategic insights, lessons learned and ethical considerations.",
};

let updatesCache: { at: number, list: any[] } = { at: 0, list: [] };
async function updates(db: any) {
  if (Date.now() - updatesCache.at < 10 * 60e3 && updatesCache.list.length) return updatesCache.list;
  let file: any[] = [];
  try { const r = await fetch('https://apojidelegraphics.github.io/Nexus-28/whats-new/changes.json'); if (r.ok) file = await r.json(); } catch { /* offline */ }
  const { data: rn } = await db.from('release_notes').select('version,title,date,highlights').eq('app', 'nexus').eq('published', true);
  const by = new Map(file.map((e: any) => [e.version, e]));
  for (const e of rn || []) if (e?.version && Array.isArray(e.highlights) && e.highlights.length) by.set(e.version, { ...(by.get(e.version) || {}), ...e });
  updatesCache = { at: Date.now(), list: [...by.values()].filter((e: any) => e.version && e.title) };
  return updatesCache.list;
}
const published = (db: any) => db.from('articles').select('num,slug,title,summary,body,category,publish_at,version').eq('status', 'published').lte('publish_at', new Date().toISOString()).order('publish_at', { ascending: false }).limit(300);

Deno.serve(async req => {
  const CORS = cors(req);
  const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  const db = createClient(URL_, SERVICE, { auth: { persistSession: false } });
  try {
    // ---------- RSS
    if (req.method === 'GET') {
      const [{ data: arts }, ups] = await Promise.all([published(db), updates(db)]);
      const items = [
        ...(arts || []).slice(0, 40).map((a: any) => ({ t: a.title, l: SITE + '#/a/' + encodeURIComponent(a.slug), d: new Date(a.publish_at), s: a.summary || strip(a.body).slice(0, 400), c: a.category || 'News' })),
        ...ups.slice(0, 40).map((u: any) => ({ t: `Nexus '28 ${u.version}: ${u.title}`, l: SITE + '#/update/' + u.version, d: new Date((u.date || '2026-01-01') + 'T12:00:00Z'), s: (u.highlights || []).join(' · '), c: 'Update' })),
      ].sort((a, b) => b.d.getTime() - a.d.getTime()).slice(0, 60);
      const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>Apoji News</title><link>${SITE}</link><description>News, stories and every Nexus '28 update from Apoji Delegraphics.</description><language>en</language>\n` +
        items.map(i => `<item><title>${x(i.t)}</title><link>${x(i.l)}</link><guid isPermaLink="false">${x(i.l)}</guid><pubDate>${i.d.toUTCString()}</pubDate><category>${x(i.c)}</category><description>${x(i.s)}</description></item>`).join('\n') + '\n</channel></rss>';
      return new Response(xml, { headers: { ...CORS, 'Content-Type': 'application/rss+xml; charset=utf-8', 'Cache-Control': 'public, max-age=600' } });
    }
    if (req.method !== 'POST') return json({ ok: false, error: 'method' }, 405);
    const b = await req.json().catch(() => ({}));
    if (b.action !== 'gladius') return json({ ok: false, message: 'Unknown action.' }, 400);

    // maintenance (Apoji Admin → Maintenance → "gladius", "news" or everything)
    const { data: maint } = await db.from('maintenance_config').select('scope,enabled,message');
    const off = (maint || []).find((m: any) => (m.enabled === true || m.enabled === 'true') && ['gladius', 'news', 'apoji_news', 'global', 'all', 'everything', 'web'].includes(String(m.scope).trim().toLowerCase()));
    if (off) return json({ ok: false, error: 'maintenance', message: off.message || 'Gladius is down for maintenance. Back soon.' });

    // prompts + limit (editable in Apoji Admin)
    const { data: rows } = await db.from('ai_prompts').select('name,prompt,daily_limit').like('name', 'gladius%');
    const P: Record<string, any> = Object.fromEntries((rows || []).map((r: any) => [r.name, r]));
    const prompt = (n: string) => String(P[n]?.prompt || DEFAULTS[n] || '');

    // who's asking: a signed-in Nexus account, or (most readers) a hash of the network address
    const jwt = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
    let who = '';
    if (jwt.split('.').length === 3) { try { const { data } = await db.auth.getUser(jwt); if (data?.user && !(data.user as any).is_anonymous) who = 'u:' + data.user.id; } catch { /* not a user */ } }
    if (!who) {
      const ip = (req.headers.get('x-forwarded-for') || req.headers.get('cf-connecting-ip') || '').split(',')[0].trim() || 'unknown';
      const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('gladius:' + ip + ':' + SERVICE.slice(-12)));
      who = 'ip:' + [...new Uint8Array(h)].slice(0, 16).map(v => v.toString(16).padStart(2, '0')).join('');
    }

    // 4.7.0: signed-in readers get more (the "Archive Intelligence" row's daily limit, 110 by default)
    const limit = Math.max(0, Math.min(10000, who.startsWith('u:') ? +(P.gladius_all?.daily_limit ?? 110) : +(P.gladius_single?.daily_limit ?? 55)));

    // what Gladius reads
    const mode = b.mode === 'all' ? 'all' : 'single', task = String(b.task || 'ask');
    let context = '';
    if (mode === 'single' && b.slug) {
      const { data: a } = await db.from('articles').select('num,title,body,category,publish_at,version').eq('slug', String(b.slug)).eq('status', 'published').lte('publish_at', new Date().toISOString()).maybeSingle();
      if (!a) return json({ ok: false, message: 'That article isn\'t available.' });
      context = `ARTICLE${a.num ? ' #' + a.num : ''}: ${a.title}\nPublished: ${String(a.publish_at).slice(0, 10)} · ${a.category || 'News'}${a.version ? " · about Nexus '28 " + a.version : ''}\n\n${strip(a.body).slice(0, 40000)}`;
    } else if (mode === 'single' && b.update) {
      const u = (await updates(db)).find((e: any) => e.version === String(b.update));
      if (!u) return json({ ok: false, message: 'That update isn\'t available.' });
      context = `NEXUS '28 UPDATE ${u.version} (${u.date || ''}): ${u.title}\n` + (u.highlights || []).map((h: string) => '- ' + h).join('\n');
    } else {
      const [{ data: arts }, ups] = await Promise.all([published(db), updates(db)]);
      const parts = [...(arts || []).map((a: any) => `#${a.num ?? ''} [${String(a.publish_at).slice(0, 10)}] ${a.title} (${a.category || 'News'}): ${(a.summary || strip(a.body)).slice(0, 700)}`),
        ...ups.map((u: any) => `[${u.date || ''}] Nexus '28 ${u.version}: ${u.title}. ${(u.highlights || []).join(' ').slice(0, 500)}`)];
      let total = 0; context = 'THE APOJI NEWS ARCHIVE (articles and Nexus updates):\n' + parts.filter(p => (total += p.length) < 70000).join('\n');
    }
    const system = [prompt(mode === 'all' && !['note', 'summarize-selection'].includes(task) ? 'gladius_all' : 'gladius_single'),
      ['chronos', 'legio', 'senatus'].includes(task) ? '\n\n' + prompt('gladius_' + task) : '',
      `\n\nToday is ${new Date().toISOString().slice(0, 10)}. Answer only from the material below; if it doesn't cover something, say so.\n\n${context}`].join('');
    const msgs = (Array.isArray(b.messages) ? b.messages : []).slice(-8).filter((m: any) => m && ['user', 'assistant'].includes(m.role) && typeof m.content === 'string').map((m: any) => ({ role: m.role, content: m.content.slice(0, 6000) }));
    if (!msgs.length || msgs[msgs.length - 1].role !== 'user') return json({ ok: false, message: 'Ask something first.' });
    if (task === 'chronos' || task === 'legio' || task === 'senatus') msgs[msgs.length - 1].content = msgs[msgs.length - 1].content || 'Go.';

    // the daily limit
    const { data: t } = await db.rpc('ai_take', { p_ai: 'gladius', p_who: who, p_limit: limit });
    if (!t?.ok) return json({ ok: false, error: 'limit', message: t?.message || `That's ${limit} questions today. Gladius is back tomorrow.` }, 429);

    const { data: keyRow } = await db.from('app_content').select('content').eq('key', 'openrouter_api_key').maybeSingle();
    const key = typeof keyRow?.content === 'string' ? keyRow.content.trim() : keyRow?.content?.key || '';
    if (!key) return json({ ok: false, message: 'Gladius isn\'t set up yet (the free Nexus key is missing).' });
    const res = await fetch('https://openrouter.ai/api/v1/chat/completions', { method: 'POST',
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json', 'HTTP-Referer': SITE, 'X-Title': 'Apoji News Gladius o28' },
      body: JSON.stringify({ model: 'openrouter/free', stream: true, max_tokens: task === 'note' || task === 'summarize-selection' ? 600 : 2200, messages: [{ role: 'system', content: system }, ...msgs] }) });
    if (!res.ok || !res.body) { const j = await res.json().catch(() => ({})); return json({ ok: false, message: j?.error?.message || 'The model said ' + res.status }); }
    return new Response(res.body, { headers: { ...CORS, 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', 'X-Gladius-Left': String(t.left ?? '') } });
  } catch (e) {
    return json({ ok: false, message: String((e as Error)?.message || e).slice(0, 200) }, 500);
  }
});
