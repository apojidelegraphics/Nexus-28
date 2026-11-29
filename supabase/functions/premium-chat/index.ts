// Nexus '28 3.12 (4.4.0: + Solis) — the Paragon & Axiom key (Supabase Edge Function "premium-chat").
// Pro and Max subscribers (and the people in their plan) run Paragon on Apoji's own key: Pro 10 tasks a day, Max 25.
// Axiom runs on it for the people the Apoji Team allowed. The key never leaves this function.
//   POST /premium-chat/chat/completions   OpenAI-style body { model: 'nexus/paragon'|'nexus/solis'|'nexus/axiom', messages, tools?, stream }
//        headers: Authorization: Bearer <Nexus sign-in token>, X-Nexus-Turn: <id of the chat turn>
//        → the model's stream, passed straight through (or JSON { error: { message } })
//   POST /premium-chat/images   (4.4.2, Solis's LuminaRender) { prompt, aspect_ratio, resolution, input_references? } → OpenRouter's
//        Image API answer. Counts with the chat turn it belongs to (X-Nexus-Turn), so a picture isn't an extra task.
//   GET  /premium-chat/status → { staff, paragon: { allowed, tier, limit, used }, axiom: { allowed, used } }
// Secrets:  supabase secrets set PREMIUM_API_KEY=sk-or-...   (an OpenRouter key)
//           supabase secrets set STORE_SERVICE_KEY=...        (3.12: aARgon3's service-role key, to know who's staff)
//           Which models run: Apoji Admin → API usage → Paragon & Axiom key (admin_settings 'premium_models'); if nothing is
//           set there, PREMIUM_PARAGON_MODEL / PREMIUM_AXIOM_MODEL, then anthropic/claude-sonnet-4.5 / anthropic/claude-opus-4.1
// Deploy:   supabase functions deploy premium-chat --no-verify-jwt     (it checks the sign-in itself)
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';

const URL_ = Deno.env.get('SUPABASE_URL')!, SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, ANON = Deno.env.get('SUPABASE_ANON_KEY')!;
const KEY = (Deno.env.get('PREMIUM_API_KEY') || '').trim().replace(/^['"]|['"]$/g, '');   // 3.11.2: stray quotes or spaces break the header
const BASE = (Deno.env.get('PREMIUM_BASE') || 'https://openrouter.ai/api/v1').replace(/\/+$/, '');
const MODELS: Record<string, string> = {
  paragon: Deno.env.get('PREMIUM_PARAGON_MODEL') || 'anthropic/claude-sonnet-4.5',
  axiom: Deno.env.get('PREMIUM_AXIOM_MODEL') || 'anthropic/claude-opus-4.1',
  // 4.4.0: Solis is an agent on Paragon's tier; it uses the same plan and tasks a day as Paragon
  solis: Deno.env.get('PREMIUM_SOLIS_MODEL') || '',
};
const PLAN_OF: Record<string, string> = { paragon: 'paragon', solis: 'paragon', axiom: 'axiom' };
// 4.4.2: Solis's picture model (Apoji Admin → API usage → Solis pictures)
const IMAGE_DEFAULT = Deno.env.get('PREMIUM_SOLIS_IMAGE_MODEL') || 'google/gemini-3.1-flash-image';
const ASPECTS = ['1:1', '16:9', '21:9', '4:3', '9:16'], RESOLUTIONS = ['1K', '2K', '4K'];
const REF = /^(https:\/\/[^\s"'<>]{4,2000}|data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]{20,})$/;
// 3.11.1: the models picked in Apoji Admin win (checked once a minute)
let picked: { at: number; v: Record<string, string> } = { at: 0, v: {} };
const MODEL_RE = /^[a-z0-9][a-z0-9._-]*\/[a-z0-9][a-z0-9._:-]*$/i;
async function modelFor(db: any, agent: string) {
  if (Date.now() - picked.at > 60e3) {
    try { const { data } = await db.from('admin_settings').select('value').eq('key', 'premium_models').maybeSingle(); picked = { at: Date.now(), v: data?.value || {} }; }
    catch { picked = { at: Date.now(), v: picked.v }; }
  }
  const m = String(picked.v?.[agent] || '');
  if (MODEL_RE.test(m)) return m;
  if (agent === 'solis_image') return IMAGE_DEFAULT;
  if (agent === 'solis' && !MODELS.solis) return modelFor(db, 'paragon');   // no Solis model picked: use Paragon's
  return MODELS[agent];
}
// aARgon3 / Mexel store: an order has to still be active for its plan to count
const STORE_URL = Deno.env.get('STORE_URL') || 'https://yuergfrpfhtcxjkcgjrx.supabase.co';
const STORE_KEY = Deno.env.get('STORE_KEY') || 'sb_publishable_tX9wZpRsI3fAlthnz4lQKA_yVdY7768';
const VOID = /^(void|voided|refunded|cancel+ed|canceled|deleted|expired|paused)$/i;
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, content-type, x-nexus-turn, apikey', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };
const H = { 'Content-Type': 'application/json', ...CORS };
const fail = (message: string, status = 403) => new Response(JSON.stringify({ error: { message } }), { status, headers: H });

// 3.12: aARgon3 staff (active, on the staff list) get the free tier like a Pro plan. Matched by email, since the store
// is its own Supabase project. Secret: STORE_SERVICE_KEY (aARgon3's service-role key). Without it, nobody counts as staff.
const STORE_SERVICE = Deno.env.get('STORE_SERVICE_KEY') || '';
const staffSeen = new Map<string, { at: number; v: boolean }>();
async function isStaff(email: string | undefined) {
  const e = String(email || '').toLowerCase().trim(); if (!e || !STORE_SERVICE) return false;
  const c = staffSeen.get(e); if (c && Date.now() - c.at < 10 * 60e3) return c.v;
  let v = false;
  try {
    const r = await fetch(`${STORE_URL}/rest/v1/staff?select=active&email=eq.${encodeURIComponent(e)}`, { headers: { apikey: STORE_SERVICE, Authorization: `Bearer ${STORE_SERVICE}` } });
    if (r.ok) v = (await r.json()).some((s: any) => s.active === true);
    else return c?.v ?? false;
  } catch { return c?.v ?? false; }
  staffSeen.set(e, { at: Date.now(), v }); return v;
}

async function orderActive(orderId: string | null) {
  if (!orderId) return true;          // admins without an order
  try {
    const r = await fetch(`${STORE_URL}/rest/v1/orders?select=status&order_id=eq.${encodeURIComponent(orderId)}`, { headers: { apikey: STORE_KEY } });
    if (!r.ok) return true;           // the store being down shouldn't stop paying people
    const [o] = await r.json();
    return !!o && !VOID.test(String(o.status || ''));
  } catch { return true; }
}

Deno.serve(async req => {
  // 3.11.1: any page may ask (it still needs a Nexus sign-in), so Apoji Admin's server check can reach it
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  const jwt = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  const userDb = createClient(URL_, ANON, { auth: { persistSession: false } });
  const { data: who } = await userDb.auth.getUser(jwt);
  if (!who?.user) return fail('Sign in to your Nexus account to use Paragon on the Nexus key.', 401);
  const uid = who.user.id;
  const db = createClient(URL_, SERVICE, { auth: { persistSession: false } });
  const path = new URL(req.url).pathname;
  const staff = await isStaff(who.user.email);

  if (req.method === 'GET' && path.endsWith('/status')) {
    const { data } = await db.rpc('premium_status', { p_user: uid, p_staff: staff });
    return new Response(JSON.stringify({ ...(data || {}), staff, models: { paragon: await modelFor(db, 'paragon'), solis: await modelFor(db, 'solis'), solis_image: await modelFor(db, 'solis_image'), axiom: await modelFor(db, 'axiom') } }), { headers: H });
  }
  if (req.method === 'POST' && path.endsWith('/images')) return images(req, db, uid, staff);
  if (req.method !== 'POST' || !path.endsWith('/chat/completions')) return fail('Not found.', 404);
  if (!KEY || !/^sk-/.test(KEY)) return fail('The Paragon & Axiom key isn’t set up yet. Use your own key in Settings → Models & keys for now.', 503);

  const body = await req.json().catch(() => null);
  if (!body || !Array.isArray(body.messages)) return fail('Bad request.', 400);
  const agent = String(body.model || '').replace(/^nexus\//, '');
  if (!(agent in MODELS)) return fail('That model isn’t on the Nexus key.', 400);
  const turn = String(req.headers.get('X-Nexus-Turn') || '').slice(0, 80) || crypto.randomUUID();

  // maintenance switched on in Apoji Admin for Paragon / Axiom / everything stops it here too
  const { data: mt } = await db.from('maintenance_config').select('scope,enabled,message');
  const off = (mt || []).find((m: any) => (m.enabled === true || m.enabled === 'true') && ['global', 'all', 'app', 'everything', agent, PLAN_OF[agent], 'premium'].includes(String(m.scope).toLowerCase().replace(/[^a-z0-9]/g, '')));
  if (off) return fail(off.message || 'Down for maintenance. Back soon.', 503);

  const { data: t, error } = await db.rpc('premium_take', { p_user: uid, p_agent: PLAN_OF[agent], p_turn: turn, p_staff: staff });
  if (error || !t) return fail('Couldn’t check your plan. Try again in a moment.', 503);
  if (!t.ok) return fail(t.message, 429);
  if (PLAN_OF[agent] === 'paragon' && !(await orderActive(t.order_id))) return fail('Your plan’s order isn’t active any more, so Paragon on the Nexus key is off. Check Settings → Subscription.', 402);

  const up = await fetch(`${BASE}/chat/completions`, {
    method: 'POST',
    headers: { ...H, Authorization: `Bearer ${KEY}`, 'HTTP-Referer': 'https://github.com/Apoji-Delegraphics/nexus-desktop', 'X-Title': 'Nexus 28 ' + agent },
    body: JSON.stringify({ model: await modelFor(db, agent), messages: body.messages, ...(body.tools?.length ? { tools: body.tools } : {}), stream: body.stream !== false, max_tokens: Math.min(+body.max_tokens || 8000, 16000), user: uid }),
  });
  if (!up.ok) {
    const txt = (await up.text()).slice(0, 300);
    let msg = txt; try { msg = JSON.parse(txt).error?.message || txt; } catch { /* plain text */ }
    // 3.11.2: a key problem says so (it used to come back as 502, which looked like a dropped connection)
    if (up.status === 401 || up.status === 403 || /auth|api key|credential/i.test(msg)) return fail('The Paragon & Axiom key isn’t set up right on the server (OpenRouter said: ' + msg + '). The Apoji Team needs to set PREMIUM_API_KEY again.', 503);
    return fail('The Nexus key: ' + msg, up.status === 429 ? 429 : up.status === 402 ? 402 : 502);
  }
  return new Response(up.body, { headers: { ...CORS, 'Content-Type': up.headers.get('Content-Type') || 'text/event-stream', 'Cache-Control': 'no-cache' } });
});

// 4.4.2: Solis's pictures on the Nexus key (Pro and Max plans, the same plan check and tasks as Paragon)
async function images(req: Request, db: any, uid: string, staff: boolean) {
  if (!KEY || !/^sk-/.test(KEY)) return fail('The Nexus key isn’t set up yet. Use your own OpenRouter key for pictures for now.', 503);
  const b = await req.json().catch(() => null);
  const prompt = String(b?.prompt || '').replace(/[\u0000-\u0008\u000b-\u001f]/g, ' ').trim().slice(0, 4000);
  if (prompt.length < 3) return fail('Describe the picture first.', 400);
  const { data: mt } = await db.from('maintenance_config').select('scope,enabled,message');
  const off = (mt || []).find((m: any) => (m.enabled === true || m.enabled === 'true') && ['global', 'all', 'app', 'everything', 'solis', 'paragon', 'premium', 'luminarender', 'lumina'].includes(String(m.scope).toLowerCase().replace(/[^a-z0-9]/g, '')));
  if (off) return fail(off.message || 'Down for maintenance. Back soon.', 503);
  const turn = String(req.headers.get('X-Nexus-Turn') || '').slice(0, 80) || crypto.randomUUID();
  const { data: t, error } = await db.rpc('premium_take', { p_user: uid, p_agent: 'paragon', p_turn: turn, p_staff: staff });
  if (error || !t) return fail('Couldn’t check your plan. Try again in a moment.', 503);
  if (!t.ok) return fail(t.message, 429);
  if (!(await orderActive(t.order_id))) return fail('Your plan’s order isn’t active any more, so pictures on the Nexus key are off. Check Settings → Subscription.', 402);
  const refs = (Array.isArray(b.input_references) ? b.input_references : []).map((r: any) => String(r?.image_url?.url || r || '')).filter((u: string) => REF.test(u)).slice(0, 8);
  const model = await modelFor(db, 'solis_image');
  const up = await fetch(`${BASE}/images`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${KEY}`, 'HTTP-Referer': 'https://github.com/Apoji-Delegraphics/nexus-desktop', 'X-Title': 'Nexus 28 solis pictures' },
    body: JSON.stringify({ model, prompt, aspect_ratio: ASPECTS.includes(b.aspect_ratio) ? b.aspect_ratio : '16:9', resolution: RESOLUTIONS.includes(String(b.resolution || '').toUpperCase()) ? String(b.resolution).toUpperCase() : '2K', n: 1, response_format: 'b64_json', user: uid,
      ...(refs.length ? { input_references: refs.map((url: string) => ({ type: 'image_url', image_url: { url } })) } : {}) }) });
  const txt = await up.text();
  if (!up.ok) { let msg = txt.slice(0, 300); try { msg = JSON.parse(txt).error?.message || msg; } catch { /* plain text */ } return fail('The Nexus key: ' + msg, up.status === 429 ? 429 : up.status === 402 ? 402 : 502); }
  let j: any = {}; try { j = JSON.parse(txt); } catch { return fail('The picture service sent something odd back.', 502); }
  return new Response(JSON.stringify({ ...j, model }), { headers: H });
}
