// 4.8.4 Daily brief in Test Run, short and sweet: a "Today" card on the start screen with the date, the weather for your
// city (if you add one), the newest story and Nexus update from Apoji News, and a "Brief me" button that has the agent
// write a 30-second brief with today's top headlines (web search, just for that message).
// Uses TR (try.js): S, sb, esc, store, send, toast.
(function () {
  'use strict';
  const T = window.TR; if (!T) return;
  const { esc, store } = T;
  const css = `.tb-card{width:100%;box-sizing:border-box;margin-top:14px;padding:12px 14px;border-radius:16px;border:1px solid var(--line);background:var(--panel);text-align:left;display:grid;gap:8px}
  .tb-h{display:flex;align-items:center;gap:8px;font:700 10.5px var(--mono);letter-spacing:.2em;color:var(--accent)}.tb-h .sp{flex:1}.tb-h small{font:500 11px var(--mono);letter-spacing:.06em;color:var(--muted)}
  .tb-row{display:flex;gap:10px;align-items:baseline;font-size:13.5px;line-height:1.35}.tb-row b{font:600 10px var(--mono);letter-spacing:.14em;color:var(--muted);min-width:64px}
  .tb-row a{color:var(--text);text-decoration:none}.tb-row a:hover,.tb-row a:focus-visible{text-decoration:underline}
  .tb-acts{display:flex;gap:8px;flex-wrap:wrap}.tb-acts button{border:1px solid var(--line);background:none;color:var(--accent);border-radius:10px;padding:6px 11px;font:600 12.5px var(--sans);cursor:pointer}
  .tb-acts button.primary{background:rgba(var(--accent-rgb),.12);border-color:var(--accent)}.tb-acts button:focus-visible{outline:2px solid var(--accent);outline-offset:2px}`;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  const NEWS = 'https://apojidelegraphics.github.io/Nexus-28/news/';
  const W = { 0: 'Clear', 1: 'Mostly clear', 2: 'Partly cloudy', 3: 'Overcast', 45: 'Fog', 48: 'Fog', 51: 'Drizzle', 53: 'Drizzle', 55: 'Drizzle', 61: 'Light rain', 63: 'Rain', 65: 'Heavy rain', 71: 'Light snow', 73: 'Snow', 75: 'Heavy snow', 80: 'Showers', 81: 'Showers', 82: 'Heavy showers', 95: 'Thunderstorms', 96: 'Thunderstorms', 99: 'Thunderstorms' };
  let data = { story: null, update: null, wx: null, at: 0 };

  async function load() {
    const out = { story: null, update: null, wx: null, at: Date.now() };
    try { const { data: a } = await T.sb.from('articles').select('slug,title,publish_at').order('publish_at', { ascending: false }).limit(1); if (a?.[0]) out.story = { title: a[0].title, url: NEWS + '#/a/' + encodeURIComponent(a[0].slug) }; } catch { /* offline */ }
    try { const r = await fetch('../whats-new/changes.json', { cache: 'no-store' }); const c = (await r.json())[0]; if (c) out.update = { title: `${c.version}: ${c.title}`, url: NEWS + '#/update/' + encodeURIComponent(c.version) }; } catch { /* offline */ }
    const city = store.get('briefCity', null);
    if (city?.lat != null) {
      try {
        const f = store.get('briefUnits', 'fahrenheit');
        const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${city.lat}&longitude=${city.lon}&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min&temperature_unit=${f}&timezone=auto&forecast_days=1`);
        const j = await r.json();
        out.wx = { place: city.name, temp: Math.round(j.current.temperature_2m), text: W[j.current.weather_code] || '', hi: Math.round(j.daily.temperature_2m_max[0]), lo: Math.round(j.daily.temperature_2m_min[0]) };
      } catch { /* no weather today */ }
    }
    data = out; paint();
  }
  function paint() {
    const host = document.getElementById('empty'); if (!host) return;
    let el = document.getElementById('tbCard');
    if (!el) { el = document.createElement('section'); el.id = 'tbCard'; el.className = 'tb-card'; el.setAttribute('aria-label', 'Your day'); host.insertBefore(el, document.getElementById('sugg')); }
    const d = new Date(), w = data.wx;
    el.innerHTML = `<div class="tb-h">TODAY<span class="sp"></span><small>${esc(d.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' }))}</small></div>
      ${w ? `<div class="tb-row"><b>WEATHER</b><span>${w.temp}° ${esc(w.text)} · H ${w.hi}° L ${w.lo}° · ${esc(w.place)}</span></div>` : ''}
      ${data.story ? `<div class="tb-row"><b>STORY</b><a href="${esc(data.story.url)}" target="_blank" rel="noopener">${esc(data.story.title)}</a></div>` : ''}
      ${data.update ? `<div class="tb-row"><b>UPDATE</b><a href="${esc(data.update.url)}" target="_blank" rel="noopener">Nexus '28 ${esc(data.update.title)}</a></div>` : ''}
      <div class="tb-acts"><button class="primary" data-tb="brief">☀ Brief me</button><button data-tb="city">${w ? 'Change city' : 'Add weather'}</button></div>`;
  }
  async function setCity() {
    const name = prompt('Your city for the weather (like "Albemarle, NC")', store.get('briefCity', null)?.name || ''); if (!name) return;
    try {
      const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name.split(',')[0].trim())}&count=5&language=en&format=json`);
      const j = await r.json(), hint = (name.split(',')[1] || '').trim().toLowerCase();
      const g = (j.results || []).find(x => hint && [x.admin1, x.country, x.country_code].some(v => String(v || '').toLowerCase().startsWith(hint))) || (j.results || [])[0];
      if (!g) return T.toast("Couldn't find that city.");
      store.set('briefCity', { name: [g.name, g.admin1].filter(Boolean).join(', '), lat: g.latitude, lon: g.longitude });
      store.set('briefUnits', g.country_code === 'US' ? 'fahrenheit' : 'celsius');
      load();
    } catch { T.toast("Couldn't look up the weather right now."); }
  }
  function briefMe() {
    const w = data.wx, facts = [w ? `Weather: ${w.temp}° and ${w.text} in ${w.place} (high ${w.hi}°, low ${w.lo}°).` : '', data.story ? `Newest Apoji News story: "${data.story.title}".` : '', data.update ? `Newest Nexus update: ${data.update.title}.` : ''].filter(Boolean).join(' ');
    const name = T.S.me?.name ? ` (call me ${T.S.me.name})` : '';
    const q = `Give me a short and sweet daily brief for ${new Date().toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}${name}: one line of hello, the weather in one line if you have it, ` +
      `the 3 biggest headlines today in one sentence each (search the web), and one line from Apoji News. Under 120 words, short bold labels. Facts I have: ${facts || 'none'}`;
    const was = T.S.web; T.S.web = true;
    Promise.resolve(T.send(q)).finally(() => { T.S.web = was; });
  }
  document.addEventListener('click', e => { const b = e.target.closest('[data-tb]'); if (!b) return; if (b.dataset.tb === 'brief') briefMe(); else setCity(); });
  // the start screen is redrawn often: put the card back each time, and refresh the data every 30 minutes
  const _pe = T.paintEmpty; if (typeof _pe === 'function') T.paintEmpty = function () { const r = _pe.apply(this, arguments); paint(); return r; };
  new MutationObserver(() => { if (document.getElementById('empty') && !document.getElementById('tbCard')) paint(); }).observe(document.getElementById('feed') || document.body, { childList: true, subtree: true });
  paint(); load(); setInterval(() => { if (Date.now() - data.at > 30 * 60e3) load(); }, 60e3);
  window.TRB = { load, paint };
})();
