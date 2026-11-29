// 4.4.1 Model settings in Test Run. The Apoji Team can change an agent's tier, its free chats, who sees it and its BETA
// label (4.4.2: and its color, gradient and tagline) in Apoji Admin (public.agent_settings); Test Run follows them like the apps do. An agent moved to the Ultra tier
// never runs on the free Nexus key, only on your own key. (The server checks the limits too: try_take.)
// Hooks used by try.js: TRS.needKey(agent)
(function () {
  'use strict';
  const T = window.TR; if (!T) return;

  function needKey(a) {
    T.toast(`${a.name} is on the Ultra tier right now, so it doesn't run on the free Nexus key. Add your own key (OpenRouter, ChatGPT, Claude or Gemini) in Settings → Keys and pick it to answer with.`, 7000);
    T.openSettings('models');
  }

  const BUILT = {}; for (const a of Object.values(T.AGENTS)) BUILT[a.id] = { ultra: !!a.ultra, limit: a.limit, color: a.color, tag: a.tag };
  async function modelSettings() {
    try {
      let { data, error } = await T.sb.from('agent_settings').select('agent,tier,free_limit,stage,beta_label,color,gradient,tagline');
      if (error) ({ data, error } = await T.sb.from('agent_settings').select('agent,tier,free_limit,stage,beta_label'));   // before apoji-admin-3.5.sql
      if (error || !Array.isArray(data)) return;
      const by = Object.fromEntries(data.map(r => [r.agent, r])), S = T.S;
      const can = st => st === 'off' || st === 'owner' ? !!S.owner : st === 'admin' ? S.channel === 'admin' || !!S.owner : st === 'beta' ? S.channel === 'admin' || !!S.tester || !!S.owner : true;
      for (const id of Object.keys(BUILT)) {
        const a = T.AGENTS[id], r = by[id]; if (!a) continue;
        a.hidden = !!r && !can(r.stage || 'all');
        a.ultra = r?.tier ? r.tier === 'ultra' : BUILT[id].ultra;
        a.limit = a.ultra ? 'Your own key' : r?.free_limit === -1 || r?.tier === 'base' ? 'Unlimited' : r?.free_limit != null ? `${r.free_limit} free chats` : r?.tier === 'standard' ? '95 free chats' : r?.tier === 'best' ? '28 free chats' : BUILT[id].limit;
        a.beta = r ? (r.beta_label == null ? r.stage === 'beta' : !!r.beta_label) : false;
        // 4.4.2 the look from Apoji Admin → Agent Settings
        const hex = x => /^#[0-9a-f]{6}$/i.test(x || '');
        a.color = hex(r?.color) ? r.color : BUILT[id].color;
        a.gradient = hex(r?.color) && Array.isArray(r.gradient) && r.gradient.length === 2 && r.gradient.every(hex) ? r.gradient : undefined;
        a.tag = r?.tagline || BUILT[id].tag;
      }
      const vis = Object.values(T.AGENTS).filter(a => !a.hidden);
      T.setAgent(T.AGENTS[S.agent]?.hidden ? (vis[0]?.id || 'flash') : S.agent, false);
    } catch { /* the table isn't there yet */ }
  }
  setTimeout(modelSettings, 1800); setInterval(modelSettings, 5 * 60e3);

  window.TRS = { needKey, modelSettings };
})();
