// Tool registry for the agent loop: built-in tools (web, Apple Calendar/Reminders) + MCP connectors.
// Each tool: { name, description, parameters } for the model, plus an executor that returns
// { content: string-for-model, activity: { label, detail, summary, sources, images } }.
const web = require('./web');
const weather = require('./weather');
const spotifyKit = require('./spotify');
const TASK_WANTS = /\b(agent\s+)?tasks?\b/i;   // 4.4.3 Agent Tasks
const SMART_WANTS = /\b(lights?|lamp|switch|plug|thermostat|temperature|heat|cool|fan|garage|door|lock|unlock|alarm|scene|goodnight|good night|blinds|curtains?|vacuum|smart home|home assistant)\b/i;   // 4.5.0
const smart = require('./smarthome');
const NEWS_WANTS = /\b(news|apoji_?news|article|articles|announcement|announced|latest update|what'?s new|changelog|release notes?)\b/i;   // 4.6.0
const JOT_WANTS = /\b(jot|jots|jotted|note (this|that|it) down|write (this|that|it) down|my notes)\b/i;   // 4.3.0
const MEDIA_WANTS = /\b(music|song|songs|playing|play|pause|skip|next track|album|artist|playlist|apple music|itunes|now playing|what'?s on|listening)\b/i;   // 4.2.0

const fmtTime = ts => new Date(ts * 1000).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
function parseWhen(s, fallback) {
  if (s === undefined || s === null || s === '') return fallback;
  if (typeof s === 'number') return s > 1e12 ? s / 1000 : s;
  const str = String(s).trim();
  const d = /^\d{4}-\d{2}-\d{2}$/.test(str) ? new Date(str + 'T00:00:00') : new Date(str);
  if (isNaN(d)) throw new Error(`Couldn't understand the date "${s}". Use ISO format like 2026-11-14T15:00.`);
  return d.getTime() / 1000;
}
const fmtSize = b => b < 1024 ? `${b} B` : b < 1048576 ? `${Math.round(b / 1024)} KB` : `${(b / 1048576).toFixed(1)} MB`;
const clip = (s, n = 12000) => (s.length > n ? s.slice(0, n) + '\n…[truncated]' : s);

const DEFS = {
  web_search: {
    description: 'Search the web for current information, news, facts, prices, or anything you are unsure about. Returns titles, URLs, snippets, and sometimes image URLs.',
    parameters: { type: 'object', properties: { query: { type: 'string', description: 'Search query' }, max_results: { type: 'integer', description: '1-10, default 5' } }, required: ['query'] },
    web: true
  },
  fetch_url: {
    description: 'Open a web page and read its main text. Use after web_search to read a source before quoting it.',
    parameters: { type: 'object', properties: { url: { type: 'string', description: 'Full http(s) URL' } }, required: ['url'] },
    web: true
  },
  weather: {
    description: "Get current weather and a daily forecast (up to 7 days) for a place. Leave location empty to use the user's default location.",
    parameters: { type: 'object', properties: { location: { type: 'string', description: 'City, e.g. "Boston, MA". Optional.' }, days: { type: 'integer', description: '1-7, default 3' } } },
    weather: true
  },
  search_chats: {
    description: "Search the user's past Nexus chats on this Mac (titles and messages). Use when the user refers to something from an earlier conversation (\"like we talked about\", \"what did you tell me about…\"). Returns matching chats with snippets and their ids.",
    parameters: { type: 'object', properties: { query: { type: 'string', description: 'Words to look for' } }, required: ['query'] },
    chats: true
  },
  read_chat: {
    description: 'Read the transcript of one past chat by its id (from search_chats).',
    parameters: { type: 'object', properties: { id: { type: 'string', description: 'Chat id from search_chats' } }, required: ['id'] },
    chats: true
  },
  knowledge_lookup: {
    description: 'Look something up in the encyclopedia (Wikipedia) and the dictionary: people, places, events, concepts, word meanings. Returns summaries with links.',
    parameters: { type: 'object', properties: { query: { type: 'string', description: 'Topic, name or word' } }, required: ['query'] },
    knowledge: true
  },
  cite_source: {
    description: 'Read a web page or article and format its citation (MLA 9, APA 7 and Chicago). Saves it to the user\'s works-cited list.',
    parameters: { type: 'object', properties: { url: { type: 'string', description: 'Full link to the source' }, project: { type: 'string', description: 'Which works-cited list to add it to (optional)' } }, required: ['url'] },
    cite: true
  },
  look_at_screen: {
    description: "Look at the user's screen: captures the front window (the app they're using, not Nexus) and returns the app name, window title and all the text in it. Use when the user refers to something on their screen (\"this\", \"this page\", \"this error\") and nothing was attached.",
    parameters: { type: 'object', properties: { whole_screen: { type: 'boolean', description: 'Capture the whole display instead of just the front window' } } },
    screen: true, confirm: true
  },
  calendar_events: {
    description: "List events from the user's Apple Calendar between two times (default: now through 7 days).",
    parameters: { type: 'object', properties: { start: { type: 'string', description: 'ISO date/time, local time' }, end: { type: 'string', description: 'ISO date/time, local time' } } },
    apple: 'calendar'
  },
  calendar_create_event: {
    description: "Create an event in the user's default Apple Calendar.",
    parameters: { type: 'object', properties: {
      title: { type: 'string' }, start: { type: 'string', description: 'ISO date/time, local time' }, end: { type: 'string', description: 'ISO date/time, local time; default start + 1h' },
      location: { type: 'string' }, notes: { type: 'string' }, all_day: { type: 'boolean' } }, required: ['title', 'start'] },
    apple: 'calendar', write: true
  },
  reminders_list: {
    description: "List the user's incomplete Apple Reminders.",
    parameters: { type: 'object', properties: {} },
    apple: 'reminders'
  },
  clipboard_history: {
    description: "Read what the user copied recently (their clipboard history on this Mac, newest first). Use when they say \"what I copied\", \"the thing I copied earlier\", \"my clipboard\".",
    parameters: { type: 'object', properties: { query: { type: 'string', description: 'Only items containing these words (optional)' }, limit: { type: 'integer', description: '1-20, default 10' } } },
    clip: true
  },
  find_files: {
    description: "Find files on the user's Mac with Spotlight (searches their home folder by file name and contents). Returns paths, sizes and when each was changed.",
    parameters: { type: 'object', properties: {
      query: { type: 'string', description: 'Words in the file name or contents' },
      kind: { type: 'string', enum: ['pdf', 'image', 'document', 'spreadsheet', 'presentation', 'video', 'audio', 'folder', 'app'], description: 'Optional file type' },
      modified_within_days: { type: 'integer', description: 'Only files changed in the last N days (optional)' } } },
    files: true
  },
  read_file: {
    description: 'Read a file on the Mac (text, PDF or image text) so you can answer questions about it. Use a path from find_files.',
    parameters: { type: 'object', properties: { path: { type: 'string' } }, required: ['path'] },
    files: true, confirm: true
  },
  open_app: { description: 'Open (or switch to) an app on the Mac by name.', parameters: { type: 'object', properties: { name: { type: 'string', description: 'e.g. "Safari", "Notes"' } }, required: ['name'] }, mac: true, confirm: true },
  open_url: { description: 'Open a web link in the default browser.', parameters: { type: 'object', properties: { url: { type: 'string' } }, required: ['url'] }, mac: true, confirm: true },
  open_file: { description: 'Open a file or folder in its default app (Finder for folders).', parameters: { type: 'object', properties: { path: { type: 'string' } }, required: ['path'] }, mac: true, confirm: true },
  list_shortcuts: { description: "List the user's Apple Shortcuts.", parameters: { type: 'object', properties: {} }, mac: true },
  run_shortcut: { description: 'Run one of the user\'s Apple Shortcuts by its exact name, optionally with text input.', parameters: { type: 'object', properties: { name: { type: 'string' }, input: { type: 'string' } }, required: ['name'] }, mac: true, confirm: true },
  set_volume: { description: 'Set the Mac\'s output volume (0-100), or mute/unmute.', parameters: { type: 'object', properties: { level: { type: 'integer' }, mute: { type: 'boolean' } } }, mac: true, confirm: true },
  dark_mode: { description: 'Turn dark mode on or off (leave "on" out to toggle).', parameters: { type: 'object', properties: { on: { type: 'boolean' } } }, mac: true, confirm: true },
  media_control: { description: 'Play, pause, skip or go back in Spotify or Apple Music (whichever is open).', parameters: { type: 'object', properties: { action: { type: 'string', enum: ['play', 'pause', 'playpause', 'next', 'previous'] }, app: { type: 'string', enum: ['Spotify', 'Music'] } }, required: ['action'] }, mac: true, confirm: true },
  set_timer: { description: 'Start a timer; Nexus notifies the user and says so out loud when it ends.', parameters: { type: 'object', properties: { minutes: { type: 'number', description: 'Length in minutes (decimals ok)' }, label: { type: 'string' } }, required: ['minutes'] }, mac: true, confirm: true },
  copy_to_clipboard: { description: 'Put text on the clipboard so the user can paste it.', parameters: { type: 'object', properties: { text: { type: 'string' } }, required: ['text'] }, mac: true, confirm: true },
  // v2.6 Axiom only (added to Axiom's turns by main.js; never in the normal toolset)
  start_operation: { description: 'Start an Operation: a long-running background job you (Axiom) work on in steps over hours or days, with a run budget. Use for tracking, monitoring or multi-day goals.',
    parameters: { type: 'object', properties: { title: { type: 'string' }, goal: { type: 'string', description: 'Complete, self-contained goal' }, every_minutes: { type: 'integer', description: 'How often to take a step (min 30, e.g. 1440 = daily)' }, max_runs: { type: 'integer', description: 'Step budget (1-60, default 14)' }, days: { type: 'integer', description: 'Stop after this many days (default 14)' } }, required: ['goal'] }, confirm: true },
  set_sentinel: { description: "Set a Sentinel: a standing order that watches a web page, the user's calendar, their flashcards or the Threat Board, and only reasons about it when it changes; it notifies, drafts or tracks a threat when the condition is met.",
    parameters: { type: 'object', properties: { title: { type: 'string' }, source: { type: 'string', enum: ['url', 'calendar', 'study', 'threats'] }, url: { type: 'string' }, condition: { type: 'string', description: 'When to trigger, in plain words' }, every_minutes: { type: 'integer', description: 'Min 30' }, draft: { type: 'boolean', description: 'Write a draft (email/message) when it triggers' }, track_threat: { type: 'boolean' } }, required: ['source', 'condition'] }, confirm: true },
  undo_recent_actions: { description: 'Undo the changes Nexus agents made on this Mac in the last N minutes (calendar events and reminders they created, volume, dark mode, clipboard). Opening apps or links cannot be undone.',
    parameters: { type: 'object', properties: { minutes: { type: 'integer', description: 'How far back, e.g. 240 for "this afternoon"' } }, required: ['minutes'] }, confirm: true },
  // 3.11 the built-in Nexus guide (added by main.js when a message is about Nexus itself)
  ...require('./guide').TOOL_DEFS,
  // 4.2.0 Media (Settings → Connectors → Media): what's playing, Apple Music
  media_now_playing: { description: "See what's playing right now on this computer (Mac: Apple Music, Spotify or a media tab in the browser; Windows: any app in the system media controls) and how far into the song.", parameters: { type: 'object', properties: {} }, media: true },
  media_controls: { description: 'Play, pause, skip or go back in whatever is playing on this computer (Apple Music, Spotify, a browser tab, any media app).', parameters: { type: 'object', properties: { action: { type: 'string', enum: ['play', 'pause', 'playpause', 'next', 'previous'] }, app: { type: 'string', description: 'Optional: "Apple Music" or "Spotify"' } }, required: ['action'] }, media: true },
  apple_music_play: { description: 'Play a song, album, artist or playlist from the user\'s Apple Music library by name (on Windows this opens the search in Apple Music).', parameters: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] }, media: true },
  apple_music_search: { description: "Search the user's Apple Music library (Mac) for songs, artists or albums.", parameters: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] }, media: true },
  // 3.13 Spotify (your own account; only when connected in Settings → Connectors)
  ...Object.fromEntries(Object.entries(spotifyKit.TOOLS).map(([k, v]) => [k, { ...v, spotify: true, confirm: spotifyKit.CONFIRM.has(k) }])),
  // 4.4.0 Solis only: LuminaRender (pictures through OpenRouter's Image API, on your own OpenRouter key)
  lumina_render: { description: "LuminaRender: make a finished picture (concept art, a scene, a character, a logo) from a detailed prompt you write like a cinematographer and art director. Pick the model: google/gemini-3.1-flash-image for general or photorealistic scenes, black-forest-labs/flux.2-pro to keep a character or style consistent (pass input_references), recraft/recraft-v4.1-vector for logos and vector art.",
    parameters: { type: 'object', properties: { prompt: { type: 'string', description: 'The full visual prompt: subject, setting, framing, lens, light, color palette (hex is fine), mood, style.' }, model: { type: 'string', enum: ['google/gemini-3.1-flash-image', 'black-forest-labs/flux.2-pro', 'recraft/recraft-v4.1-vector'] }, aspect_ratio: { type: 'string', enum: ['16:9', '21:9', '1:1', '4:3', '9:16'] }, resolution: { type: 'string', enum: ['1K', '2K', '4K'] }, input_references: { type: 'array', items: { type: 'string' }, description: 'Up to 8 reference picture URLs (https) or data URIs, for keeping characters and style the same.' } }, required: ['prompt'] }, lumina: true },
  // 4.3.0 Jots everywhere: any agent can read and add jots (Jots & Docs)
  jots_list: { description: "List the user's recent jots (quick notes saved in Jots & Docs), newest first.", parameters: { type: 'object', properties: { query: { type: 'string', description: 'Optional words to filter by' } } }, jots: true },
  agent_task_start: { description: 'Start one or more Agent Tasks (the code-stream background tasks the user can watch in the Agent Tasks window). Use when the user asks you to start, run or launch a task or agent task for some time. They are visual only: nothing real is done.', parameters: { type: 'object', properties: { minutes: { type: 'number', description: 'How long, in minutes (0.1 to 1440)' }, agent: { type: 'string', description: 'Which agent does it (flash, lyte, neodela, solis, paragon, or empty for you)' }, count: { type: 'integer', description: 'How many to start at once (1 to 8)' } }, required: ['minutes'] }, tasks: true },
  jot_add: { description: 'Save a short note to the user\'s Jots (Jots & Docs). Use when they ask you to jot, note down or write something down.', parameters: { type: 'object', properties: { text: { type: 'string' } }, required: ['text'] }, jots: true },
  // 4.6.0 Apoji_News: the newest articles and Nexus updates
  news_latest: { description: "Read the newest posts on Apoji News (the news site by Apoji Press, part of Apoji Group): articles and Nexus '28 updates, newest first, with links. Use when the user asks about news, announcements, what's new or a recent update.", parameters: { type: 'object', properties: { count: { type: 'integer', description: '1-12, default 6' } } }, news: true },
  // 4.5.0 Smart home (high beta): Home Assistant
  smart_home_list: { description: "List the user's smart home devices from Home Assistant (lights, switches, scenes, thermostats, locks, covers, sensors) with their current state. Filter by words like \"kitchen\" or \"light\".", parameters: { type: 'object', properties: { filter: { type: 'string' } } }, smart: true },
  smart_home_control: { description: 'Control a Home Assistant device: on, off, toggle, open, close, stop, lock, unlock, arm_home, arm_away, disarm, activate (scene), run (script), set_temperature, brightness, play, pause, start, dock. Use the entity id from smart_home_list. Locks, garage doors, gates and alarms always ask the user first.',
    parameters: { type: 'object', properties: { entity_id: { type: 'string' }, action: { type: 'string', enum: Object.keys(smart.ACTIONS) }, temperature: { type: 'number' }, brightness: { type: 'integer', description: '1-100 percent' }, name: { type: 'string', description: 'The device\'s friendly name' } }, required: ['entity_id', 'action'] },
    smart: true, confirmIf: a => !a || smart.sensitive(a.entity_id, a.name) },
  reminders_create: {
    description: 'Create an Apple Reminder, optionally with a due date/time.',
    parameters: { type: 'object', properties: { title: { type: 'string' }, due: { type: 'string', description: 'ISO date/time, local time' }, notes: { type: 'string' } }, required: ['title'] },
    apple: 'reminders', write: true
  }
};

// Which built-in tools are available for this persona/turn.
// Hints from the user's message: chat agents get read-only Mac tools only when the message is about them.
const wantsClipboard = t => /\b(clipboard|copied|i copied|just copied|copy history)\b/i.test(String(t || ''));
const wantsFiles = t => /\b(find|where'?s|where is|locate|look for|search (for|my)|open)\b.{0,40}\b(file|files|pdf|doc|docs|document|spreadsheet|presentation|folder|photo|screenshot|essay|notes?)\b/i.test(String(t || ''));

function builtinNames({ agentic, settings, helperBuilt, recall, text = '', platform = process.platform }) {
  const names = [];
  const mac = platform === 'darwin' || process.env.NEXUS_FAKE_MAC === '1';
  // Past chats: Paragon always; other agents when the message refers to an earlier conversation.
  if (settings.chatSearch?.enabled !== false && (agentic || recall)) names.push('search_chats', 'read_chat');
  const webOn = settings.web?.enabled !== false;
  if (webOn && (agentic || settings.web?.chatAgents)) names.push('web_search', 'fetch_url');
  if (settings.weather?.enabled !== false && (agentic || settings.web?.chatAgents)) names.push('weather');
  if (agentic && settings.screen?.enabled !== false) names.push('look_at_screen');
  if (settings.spotify?.connected && settings.spotify?.enabled !== false && (agentic || spotifyKit.WANTS.test(String(text || '')))) names.push(...Object.keys(spotifyKit.TOOLS));
  // 4.2.0: Media connectors. Any agent gets them when you ask about music; Paragon always (when they're on).
  { const md = settings.media || {}, wants = agentic || MEDIA_WANTS.test(String(text || '')), desk = mac || platform === 'win32';
    if (wants && desk && md.nowPlaying !== false) names.push('media_now_playing', 'media_controls');
    if (wants && desk && md.appleMusic) names.push('apple_music_play', ...(mac ? ['apple_music_search'] : [])); }
  if (agentic && helperBuilt) {
    if (settings.apple?.calendar) names.push('calendar_events', 'calendar_create_event');
    if (settings.apple?.reminders) names.push('reminders_list', 'reminders_create');
  }
  if (agentic || JOT_WANTS.test(String(text || ''))) names.push('jots_list', 'jot_add');   // 4.3.0
  if (TASK_WANTS.test(String(text || ''))) names.push('agent_task_start');   // 4.4.3
  if (NEWS_WANTS.test(String(text || ''))) names.push('news_latest');   // 4.6.0
  if (settings.smartHome?.connected && settings.smartHome?.enabled !== false && settings.smartHome?.allowed && (agentic || SMART_WANTS.test(String(text || '')))) names.push('smart_home_list', 'smart_home_control');   // 4.5.0 (high beta)
  if (settings.clipboard?.history !== false && (agentic || wantsClipboard(text))) names.push('clipboard_history');
  const win = platform === 'win32';   // 3.5: the same tools on Windows (no Shortcuts there)
  if ((mac || win) && settings.files?.enabled !== false && (agentic || wantsFiles(text))) names.push('find_files', 'read_file');
  if (mac && agentic && settings.macActions?.enabled !== false) names.push('open_app', 'open_url', 'open_file', 'list_shortcuts', 'run_shortcut', 'set_volume', 'dark_mode', 'media_control', 'set_timer', 'copy_to_clipboard');
  else if (win && agentic && settings.macActions?.enabled !== false) names.push('open_app', 'open_url', 'open_file', 'set_volume', 'dark_mode', 'media_control', 'set_timer', 'copy_to_clipboard');
  return names;
}

function buildToolset({ agentic, settings, helperBuilt, mcp, recall = false, text = '', platform }) {
  const names = builtinNames({ agentic, settings, helperBuilt, recall, text, platform });
  const tools = names.map(n => ({ name: n, description: DEFS[n].description, parameters: DEFS[n].parameters }));
  const routes = {};
  if (agentic && mcp) {
    const m = mcp.agentTools();
    tools.push(...m.tools);
    Object.assign(routes, m.routes);
  }
  const labels = tools.map(t => t.name);
  return { tools, routes, labels };
}

// Human-facing description of a call (status line + approval card).
function describe(name, args, route) {
  args = args || {};
  switch (name) {
    case 'web_search': return { label: 'Searching the web', detail: args.query || '' };
    case 'fetch_url': { let h = args.url; try { h = new URL(args.url).hostname.replace(/^www\./, ''); } catch {} return { label: 'Reading page', detail: h }; }
    case 'spotify_now_playing': case 'spotify_search': case 'spotify_play': case 'spotify_control': case 'spotify_queue': case 'spotify_create_playlist': case 'spotify_devices': return spotifyKit.describe(name, args);
    case 'weather': return { label: 'Checking weather', detail: args.location || '' };
    case 'lumina_render': return { label: 'Making a picture (LuminaRender)', detail: String(args.prompt || '').slice(0, 90) };
    case 'jots_list': return { label: 'Reading your jots', detail: args.query || '' };
    case 'agent_task_start': return { label: 'Starting an Agent Task', detail: `${args.count > 1 ? args.count + ' × ' : ''}${args.minutes} min${args.agent ? ' · ' + args.agent : ''}` };
    case 'news_latest': return { label: 'Reading Apoji News', detail: '' };
    case 'smart_home_list': return { label: 'Checking your smart home', detail: String(args.filter || '') };
    case 'smart_home_control': return { label: `Smart home: ${String(args.action || '').replace(/_/g, ' ')}`, detail: String(args.name || args.entity_id || '') };
    case 'jot_add': return { label: 'Jotting a note', detail: String(args.text || '').slice(0, 80) };
    case 'media_now_playing': return { label: 'Checking what’s playing', detail: '' };
    case 'media_controls': return { label: 'Controlling music', detail: `${args.action || ''}${args.app ? ' · ' + args.app : ''}` };
    case 'apple_music_play': return { label: 'Playing in Apple Music', detail: args.query || '' };
    case 'apple_music_search': return { label: 'Searching Apple Music', detail: args.query || '' };
    case 'search_chats': return { label: 'Looking through past chats', detail: args.query || '' };
    case 'nexus_guide': return { label: 'Checking the Nexus guide', detail: args.query || '' };
    case 'open_settings': return { label: 'Open Settings', detail: args.tab || '' };
    case 'change_setting': { const d = require('./guide').SETTABLE[args.key]; return { label: 'Change a Nexus setting', detail: `${d?.label || args.key} → ${/^(true|on|yes)$/i.test(String(args.value)) && d?.type === 'bool' ? 'On' : /^(false|off|no)$/i.test(String(args.value)) && d?.type === 'bool' ? 'Off' : args.value}` }; }
    case 'read_chat': return { label: 'Reading a past chat', detail: '' };
    case 'look_at_screen': return { label: 'Look at your screen', detail: args.whole_screen ? 'Whole screen' : 'Front window' };
    case 'cite_source': { let h = args.url; try { h = new URL(args.url).hostname.replace(/^www\./, ''); } catch {} return { label: 'Making a citation', detail: h }; }
    case 'knowledge_lookup': return { label: 'Looking it up', detail: args.query || '' };
    case 'clipboard_history': return { label: 'Checking your clipboard history', detail: args.query || '' };
    case 'find_files': return { label: 'Searching your Mac', detail: [args.query, args.kind].filter(Boolean).join(' · ') };
    case 'read_file': return { label: 'Read a file', detail: String(args.path || '').replace(/^\/Users\/[^/]+/, '~') };
    case 'open_app': return { label: 'Open an app', detail: args.name || '' };
    case 'open_url': return { label: 'Open a link', detail: args.url || '' };
    case 'open_file': return { label: 'Open a file', detail: String(args.path || '').replace(/^\/Users\/[^/]+/, '~') };
    case 'list_shortcuts': return { label: 'Checking your Shortcuts', detail: '' };
    case 'run_shortcut': return { label: 'Run a Shortcut', detail: `${args.name || ''}${args.input ? ' — with: ' + String(args.input).slice(0, 80) : ''}` };
    case 'set_volume': return { label: 'Change the volume', detail: args.mute === true ? 'Mute' : args.mute === false ? 'Unmute' : `${args.level}%` };
    case 'dark_mode': return { label: 'Change appearance', detail: args.on === undefined ? 'Toggle dark mode' : args.on ? 'Dark mode on' : 'Dark mode off' };
    case 'media_control': return { label: 'Control music', detail: `${args.action || ''}${args.app ? ' · ' + args.app : ''}` };
    case 'start_operation': return { label: 'Start an Operation', detail: `${args.title || String(args.goal || '').slice(0, 80)} · every ${args.every_minutes >= 1440 ? Math.round(args.every_minutes / 1440) + ' day(s)' : (args.every_minutes || 1440) + ' min'} · up to ${args.max_runs || 14} steps` };
    case 'set_sentinel': return { label: 'Set a Sentinel', detail: `${args.source === 'url' ? args.url : args.source}: ${String(args.condition || '').slice(0, 100)}` };
    case 'undo_recent_actions': return { label: 'Undo recent changes', detail: `Everything Nexus changed in the last ${args.minutes} minutes` };
    case 'set_timer': return { label: 'Start a timer', detail: `${args.minutes} min${args.label ? ' — ' + args.label : ''}` };
    case 'copy_to_clipboard': { const t = String(args.text || ''); return { label: 'Copy to clipboard', detail: t.length > 120 ? t.slice(0, 117) + '…' : t }; }
    case 'calendar_events': return { label: 'Checking calendar', detail: '' };
    case 'calendar_create_event': {
      let when = args.start;
      try { const s = parseWhen(args.start); when = fmtTime(s); } catch {}
      return { label: 'Add calendar event', detail: `${args.title || 'Event'} — ${when}${args.location ? ' · ' + args.location : ''}` };
    }
    case 'reminders_list': return { label: 'Checking reminders', detail: '' };
    case 'reminders_create': {
      let due = '';
      try { if (args.due) due = ' — due ' + fmtTime(parseWhen(args.due)); } catch {}
      return { label: 'Add reminder', detail: `${args.title || 'Reminder'}${due}` };
    }
    default: {
      const r = route || {};
      const short = JSON.stringify(args);
      return { label: `${r.connector || 'Connector'}: ${(r.tool || name).replace(/_/g, ' ')}`, detail: short.length > 160 ? short.slice(0, 157) + '…' : short };
    }
  }
}
function needsConfirm(name, route, args) {
  if (DEFS[name]?.confirmIf) return !!DEFS[name].confirmIf(args);   // 4.5.0: smart home asks only for locks, garage doors, gates and alarms
  if (DEFS[name]) return !!(DEFS[name].write || DEFS[name].confirm);
  return !!route?.confirm;
}

async function execute(name, args, { settings, getKey, helper, mcp, routes, signal, screen, chats, mac, clip: clipHist, attachments, cite, guide, spotify, media, jots, lumina, tasks, smartHome, news }) {
  if (DEFS[name]?.news) {   // 4.6.0
    if (!news) return { content: 'Apoji News isn’t reachable here.', error: true };
    const items = await news(Math.max(1, Math.min(12, +args.count || 6)));
    return { content: items.length ? items.map((n, i) => `${i + 1}. [${n.kind === 'update' ? 'Update' : n.category}] ${n.title}${n.headline ? ': ' + n.headline : ''}${n.summary ? ' — ' + n.summary : ''} (${n.at ? new Date(n.at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : ''}) ${n.url}`).join('\n') : 'No posts yet.', activity: { summary: `${items.length} Apoji_News post${items.length === 1 ? '' : 's'}` } };
  }
  if (DEFS[name]?.smart) {   // 4.5.0
    if (!smartHome) return { content: 'Smart home isn’t connected (Settings → Home → Smart home).', error: true };
    try {
      if (name === 'smart_home_list') { const l = await smartHome.list(args.filter); return { content: smart.describeList(l), activity: { summary: `${l.length} device${l.length === 1 ? '' : 's'}` } }; }
      const r = await smartHome.control(args.entity_id, args.action, args); return { content: `Done: ${r.action} ${r.entity}.`, activity: { summary: `${r.action} · ${r.entity}` } };
    } catch (e) { return { content: e.message, error: true }; }
  }
  if (DEFS[name]?.tasks) {   // 4.4.3
    if (!tasks) return { content: 'Agent Tasks aren’t available here.', error: true };
    const min = Math.max(0.1, Math.min(1440, +args.minutes || 0));
    const r = tasks.start({ ms: Math.round(min * 60e3), agent: String(args.agent || ''), count: Math.max(1, Math.min(8, Math.round(+args.count || 1))), source: 'agent' });
    if (!r.ok) return { content: r.error, error: true };
    return { content: `Started ${r.tasks.length} Agent Task${r.tasks.length > 1 ? 's' : ''} (${r.tasks[0].label}) with ${r.agent.name}. They show in the Agent Tasks window.`, activity: { summary: `Agent Task${r.tasks.length > 1 ? 's' : ''} started · ${r.agent.name}` } };
  }
  if (DEFS[name]?.lumina) {   // 4.4.0
    if (!lumina) return { content: 'LuminaRender is only for Nexus \'28 Solis.', error: true };
    const r = await lumina.render(args || {});
    return { content: `Made the picture (${r.model}, ${r.aspect_ratio}, ${r.resolution}). It is showing in the chat${r.fellBack ? ' (the model asked for wasn\'t available, so the default model made it)' : ''}. Describe it briefly; don't paste the image or its data.`,
      activity: { summary: `Picture made · ${r.aspect_ratio} · ${r.resolution}`, cards: [r.card] } };
  }
  if (DEFS[name]?.jots) {   // 4.3.0
    if (!jots) return { content: 'Jots aren’t available here.', error: true };
    if (name === 'jot_add') { const t = String(args.text || '').trim().slice(0, 4000); if (!t) return { content: 'Nothing to jot.', error: true }; jots.add(t); return { content: 'Jotted. It is in Jots & Docs.', activity: { summary: 'Jotted a note' } }; }
    const q = String(args.query || '').toLowerCase(), rows = jots.list().filter(j => !q || j.text.toLowerCase().includes(q));
    return { content: rows.length ? rows.map((j, i) => `${i + 1}. ${j.text} (${new Date(j.ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })})`).join('\n') : 'No jots yet.', activity: { summary: `${rows.length} jot${rows.length === 1 ? '' : 's'}` } };
  }
  if (DEFS[name]?.media) {   // 4.2.0
    if (!media) return { content: 'Media controls aren’t available here.', error: true };
    try {
      if (name === 'media_now_playing') return { content: media.describe(await media.nowPlaying()) };
      if (name === 'media_controls') return { content: await media.control(String(args.action || 'playpause'), String(args.app || '')) };
      if (name === 'apple_music_play') { const r = await media.musicPlay(args.query); if (r.open && media.open) media.open(r.open); return { content: r.text + (r.url ? ' You can find it at ' + r.url : '') }; }
      if (name === 'apple_music_search') return { content: (await media.musicSearch(args.query)).text };
    } catch (e) { return { content: e.message, error: true }; }
  }
  args = args || {};
  if (spotifyKit.TOOLS[name]) {
    if (!spotify) return { content: 'Spotify isn\'t available here.' };
    try { return { content: (await spotify.call(name, args)).text }; } catch (e) { return { content: e.message, error: true }; }
  }
  if (name === 'nexus_guide' || name === 'open_settings' || name === 'change_setting') {
    if (!guide) return { content: 'The Nexus guide isn\'t available here.' };
    if (name === 'nexus_guide') return { content: guide.search(String(args.query || '')) };
    if (name === 'open_settings') { guide.open(String(args.tab || 'general')); return { content: `Opened Settings → ${args.tab}.` }; }
    const r = guide.change(String(args.key || ''), args.value);
    return { content: r.error ? 'Not changed: ' + r.error : `Done: ${r.label}.` };
  }
  if (name === 'cite_source') {
    const citations = require('./citations');
    const c = await citations.fromUrl(args.url, web);
    const saved = cite ? cite.add({ ...c, project: args.project }) : c;
    const out = ['mla', 'apa', 'chicago'].map(s => `${citations.LABELS[s]}: ${citations.format(c, s)}`).join('\n');
    const missing = [!c.authors.length && 'author', !c.date && 'publication date'].filter(Boolean);
    return { content: `${out}${missing.length ? `\n(Not found on the page: ${missing.join(', ')}.)` : ''}`, activity: { summary: c.title ? c.title.slice(0, 60) : 'Citation', sources: [{ title: c.title || c.url, url: c.url }], cards: [{ type: 'citation', id: saved.id, title: c.title, mla: citations.format(c, 'mla'), apa: citations.format(c, 'apa'), chicago: citations.format(c, 'chicago') }] } };
  }
  if (name === 'knowledge_lookup') {
    const knowledge = require('./knowledge');
    const r = await knowledge.lookup(args.query, { signal });
    const a = r.articles[0];
    const cards = [];
    if (a || r.definition) cards.push({ type: 'reference', title: a?.title || r.definition.word, description: a?.description || '', extract: (a?.extract || '').slice(0, 600), url: a?.url || '', thumb: a?.thumb || '', definition: r.definition });
    return { content: clip(knowledge.format(r), 9000), activity: { summary: a ? a.title : r.definition ? `Defined "${r.definition.word}"` : 'Nothing found', sources: r.articles.map(x => ({ title: x.title + ' — Wikipedia', url: x.url })), cards } };
  }
  if (name === 'clipboard_history') {
    if (!clipHist) throw new Error('Clipboard history is off (Settings → Mac).');
    const { formatHistory } = require('./cliphistory');
    const list = clipHist.list();
    return { content: formatHistory(list, { query: args.query, limit: Math.max(1, Math.min(20, args.limit || 10)) }), activity: { summary: `${list.length} item${list.length === 1 ? '' : 's'} copied recently` } };
  }
  if (name === 'find_files') {
    if (!mac) throw new Error('The file finder is unavailable.');
    const rows = await mac.findFiles({ query: args.query, kind: args.kind, days: args.modified_within_days });
    const tilde = p => p.replace(/^\/Users\/[^/]+/, '~');
    const lines = rows.map((r, i) => `${i + 1}. ${r.name}${r.dir ? '/' : ''}\n   ${r.path}\n   ${r.dir ? 'folder' : fmtSize(r.size)} · changed ${new Date(r.modified).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`);
    return { content: lines.join('\n') || 'No files found. Try other words, or fewer filters.', activity: { summary: `${rows.length} file${rows.length === 1 ? '' : 's'}`, files: rows.slice(0, 8).map(r => ({ path: r.path, name: r.name, short: tilde(r.path) })) } };
  }
  if (name === 'read_file') {
    if (!attachments) throw new Error('Reading files is unavailable.');
    const p = String(args.path || '').replace(/^~(?=\/|$)/, require('os').homedir());
    const a = await attachments.fromPath(p);
    return { content: `File: ${a.name}\n\n${clip(a.text || '(no readable text)', 30000)}`, activity: { summary: `Read ${a.name}`, attachments: [attachments.public(a)] } };
  }
  if (DEFS[name]?.mac) {
    if (!mac) throw new Error('Mac actions are unavailable.');
    const text = await mac.actions[name](args);
    return { content: text, activity: { summary: text.split('\n')[0].slice(0, 80) } };
  }
  if (name === 'search_chats' || name === 'read_chat') {
    if (!chats) throw new Error('Chat history is unavailable.');
    if (name === 'search_chats') {
      const r = chats.search(args.query || '');
      return { content: r.text, activity: { summary: r.count ? `Looked through ${r.count} past chat${r.count === 1 ? '' : 's'}` : 'No matching chats', chats: r.found } };
    }
    const r = chats.read(args.id);
    return { content: r.text, activity: { summary: r.title ? `Read "${r.title.slice(0, 40)}"` : 'Chat not found', chats: r.title ? [{ id: args.id, title: r.title }] : [] } };
  }
  if (name === 'look_at_screen') {
    if (!screen) throw new Error('Screen awareness is unavailable.');
    const a = await screen.capture({ mode: args.whole_screen ? 'screen' : 'window' });
    return {
      content: `App: ${a.app || 'unknown'}\nWindow: ${a.title || '(untitled)'}\n\nText on screen:\n${clip(a.text || '(no readable text)', 12000)}`,
      activity: { summary: a.app ? `${a.app}${a.title ? ' — ' + a.title.slice(0, 40) : ''}` : 'Screen', attachments: [{ id: a.id, name: a.name, kind: a.kind, mime: a.mime, thumb: a.thumb }] }
    };
  }
  if (name === 'web_search') {
    const provider = settings.web?.provider || 'duckduckgo';
    const r = await web.search({ provider, query: args.query, max: args.max_results || 5, key: getKey(provider), signal });
    const lines = r.results.map((x, i) => `${i + 1}. ${x.title}\n   ${x.url}\n   ${x.snippet}`);
    if (r.images.length) lines.push(`\nImage URLs:\n${r.images.slice(0, 6).join('\n')}`);
    return {
      content: lines.join('\n') || 'No results.',
      activity: { summary: `${r.results.length} result${r.results.length === 1 ? '' : 's'}`, sources: r.results.map(x => ({ title: x.title, url: x.url })), images: r.images.slice(0, 6) }
    };
  }
  if (name === 'fetch_url') {
    const video = require('./video');   // 4.0: a video link gives its title, caption and transcript instead of the page's HTML
    if (video.siteOf(String(args.url || ''))) { try { const v = await video.info(String(args.url), { fetchText: web.fetchText, signal }); return { content: video.describe(v), activity: { summary: v.title || 'Video', sources: [{ title: v.title || args.url, url: args.url }], images: v.thumb ? [v.thumb] : [] } }; } catch {} }
    const p = await web.fetchPage(args.url, { signal });
    return {
      content: `Title: ${p.title}\nURL: ${p.url}\n${p.image ? `Image: ${p.image}\n` : ''}\n${p.text}`,
      activity: { summary: p.title || 'Read page', sources: [{ title: p.title || p.url, url: p.url }], images: p.image ? [p.image] : [] }
    };
  }
  if (name === 'weather') {
    const r = await weather.forecast({ location: args.location || settings.weather?.location, days: args.days || 3, units: settings.weather?.units, signal });
    return { content: r.content, activity: { summary: `${r.card.now.temp}${r.card.unit} ${r.card.now.text.toLowerCase()} · ${r.card.place}`, cards: [r.card] } };
  }
  if (DEFS[name]?.apple) {
    if (!helper?.available()) throw new Error('Apple Calendar/Reminders need the NexusCore helper (npm run build:helper).');
    const id = 'ek-' + Math.random().toString(36).slice(2);
    const req = obj => helper.request({ id, ...obj }, ['result'], 30000).then(ev => ev.data);
    if (name === 'calendar_events') {
      const start = parseWhen(args.start, Date.now() / 1000);
      const end = parseWhen(args.end, start + 7 * 86400);
      const events = await req({ cmd: 'cal_list', start, end });
      const lines = events.map(e => `• ${e.title} — ${e.allDay ? new Date(e.start * 1000).toDateString() + ' (all day)' : fmtTime(e.start) + ' to ' + fmtTime(e.end)}${e.location ? ' @ ' + e.location : ''} [${e.calendar}]`);
      return { content: lines.join('\n') || 'No events in that range.', activity: { summary: `${events.length} event${events.length === 1 ? '' : 's'}` } };
    }
    if (name === 'calendar_create_event') {
      const start = parseWhen(args.start);
      const end = parseWhen(args.end, start + 3600);
      const r = await req({ cmd: 'cal_create', title: args.title, start, end, location: args.location || '', notes: args.notes || '', allDay: !!args.all_day });
      return { content: `Created "${r.title}" on ${fmtTime(r.start)} in ${r.calendar}.`, activity: { summary: 'Event created' }, ...(r.id ? { undo: { cmd: 'cal_delete', eventId: r.id, what: `event "${r.title}"` } } : {}) };
    }
    if (name === 'reminders_list') {
      const items = await req({ cmd: 'rem_list' });
      const lines = items.map(r => `• ${r.title}${r.due ? ' — due ' + fmtTime(r.due) : ''} [${r.list}]`);
      return { content: lines.join('\n') || 'No open reminders.', activity: { summary: `${items.length} reminder${items.length === 1 ? '' : 's'}` } };
    }
    if (name === 'reminders_create') {
      const due = args.due ? parseWhen(args.due) : undefined;
      const r = await req({ cmd: 'rem_create', title: args.title, notes: args.notes || '', ...(due ? { due } : {}) });
      return { content: `Created reminder "${r.title}"${r.due ? ' due ' + fmtTime(r.due) : ''} in ${r.list}.`, activity: { summary: 'Reminder created' }, ...(r.id ? { undo: { cmd: 'rem_delete', itemId: r.id, what: `reminder "${r.title}"` } } : {}) };
    }
  }
  const route = routes?.[name];
  if (route && mcp) {
    const r = await mcp.call(route, args, signal);
    if (r.isError) throw new Error(clip(r.text, 600));
    return { content: clip(r.text), activity: { summary: 'Done', images: r.images } };
  }
  throw new Error(`Unknown tool "${name}".`);
}

module.exports = { buildToolset, execute, describe, needsConfirm, parseWhen, DEFS, wantsClipboard, wantsFiles };
