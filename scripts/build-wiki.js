// 4.8.4: builds the GitHub wiki (github.com/apojidelegraphics/Nexus-28/wiki) from what's already in the repo, so it never
// drifts from the app: Features from the in-app guide (src/guide.js), Release History from docs/whats-new/changes.json,
// shortcuts from the settings defaults (src/store.js), plus the hand-written pages below.
//   npm run wiki              → writes the pages into ../Nexus-28.wiki (if you cloned it there), else wiki-out/
//   npm run wiki -- <folder>  → writes them there
// Then: cd ../Nexus-28.wiki && git add -A && git commit -m "Wiki for <version>" && git push
// Axiom is a restricted beta, so it's left out of every page (like the public release notes).
'use strict';
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const pkg = require(path.join(root, 'package.json'));
const V = pkg.version;
const { FEATURES } = require(path.join(root, 'src', 'guide.js'));
const changes = JSON.parse(fs.readFileSync(path.join(root, 'docs', 'whats-new', 'changes.json'), 'utf8'));
const store = fs.readFileSync(path.join(root, 'src', 'store.js'), 'utf8');

const SITE = 'https://apojidelegraphics.github.io/Nexus-28';
const REL = 'https://github.com/apojidelegraphics/Nexus-28/releases';
const hidden = t => /axiom|apex/i.test(t);
const noWiki = t => String(t).replace(/\[\[/g, '\\[\\[');   // text from the app that happens to contain [[ … ]] isn't a wiki link
const foot = `\n\n---\n<sub>Nexus '28 ${V} · Apoji Delegraphics (Apoji Group) · This page is made from the app itself and updated with every release.</sub>\n`;
const page = (title, body) => `# ${title}\n\n${body.trim()}${foot}`;
// "Settings → General" etc. read better in bold; bare links become real links
const fmt = t => noWiki(t).replace(/(https:\/\/[^\s)]+?)([.,;]?)(\s|$)/g, '<$1>$2$3').replace(/((?:Settings|☰|N28C|History|Study|The \? button|Cirkts shop|⋯)(?: → (?:(?!(?:lists|shows|has|finds|puts|records|asks|picks|makes|gives|turns|keeps|is|are|so|then|to|in|on|with|or|and lets)\b)[\w'&@-]+ ?){1,4})+)/g, m => '**' + m.trim() + '**' + (m.endsWith(' ') ? ' ' : ''));

// ---------- Home
const home = `**Nexus '28** is an AI assistant from **Apoji Delegraphics**, with models by **Apoji Minds** (both part of **Apoji Group**). It started as a website and now runs on your Mac and Windows PC, your phone, and the web, with a team of agents that know each other by name.

> **Latest version: ${V}** · [Download](${REL}/latest) · [What's new](${SITE}/whats-new/) · [Apoji News](${SITE}/news/) · [User guide](${SITE}/guide/)

---

## Get Nexus

| Where | What it is | Get it |
|---|---|---|
| **Mac** | The full app: chat, voice, Command Center, Agent Tasks, missions, screen help | [Download the .dmg](${REL}/latest) |
| **Windows** | The full app for PCs | [Download the Setup .exe](${REL}/latest) |
| **N28C** (phone) | Your computer in your pocket: chat, study, Agent Tasks, Command Center | [Open N28C](${SITE}/companion/) |
| **Test Run** (browser) | Nexus in a browser, for when you can't install the app | [Try it](${SITE}/try/) |

New here? Start with **[[Getting Started]]**.

---

## The agents

| Agent | Good at |
|---|---|
| **Flash** | The fastest answers. Quick questions, math, short rewrites |
| **Lyte** | Balanced everyday help: studying, writing, explaining |
| **Neodela** | Deep thinking: long problems, careful reasoning |
| **Paragon** | The agent that does things: uses tools, opens apps, searches the web, reads your screen and files |
| **Solis** | Pictures and creative work |

Type \`@\` and an agent's name to switch, or just say **"Hey Paragon"**. More in **[[Agents]]**.

---

## Highlights

- **Command Center**: a fullscreen orb with live panels (time, weather, your computer's stats, calendar, goals, Agent Tasks, missions, music, news). Talk to it with "Hey Nexus". Drag panels anywhere.
- **Hey Nexus**: hands-free voice. Have a conversation, call an agent by name, talk over it to interrupt, pause it mid-sentence.
- **Morning Brief**: your day, your goals, real headlines and Apoji News, every morning.
- **Agent Tasks and Missions**: give an agent a goal and let it work in the background.
- **Study**: flashcards, quizzes, classes and a weekly report card.
- **Cirkts shop**: orb skins, app themes, profile frames and more, earned by using Nexus.

See every feature in **[[Features]]**.

---

## Help

- **[[Getting Started]]**: install, permissions, sign in, pair your phone
- **[[Keyboard Shortcuts and Voice Commands]]**
- **[[Troubleshooting]]**: screen capture, the blue App Control icon, N28C saying "offline", and more
- **[[Release History]]**: every version and what changed
- **[[For Developers]]**: building Nexus, running the tests, the release process

Found a bug or have an idea? [Open an issue](https://github.com/apojidelegraphics/Nexus-28/issues), or use **Settings → General → Feedback** in the app.`;

// ---------- Getting Started
const start = `## 1. Install it

**Mac**
1. Download **Nexus-28-${V}-arm64.dmg** from the [latest release](${REL}/latest).
2. Open it and drag **Nexus '28** into **Applications**.
3. The first time, **right-click Nexus '28 → Open** (it isn't from the App Store, so macOS asks once).

**Windows**
1. Download **Nexus-28-Setup-${V}.exe** from the [latest release](${REL}/latest) and run it.
2. If Windows SmartScreen appears, click **More info → Run anyway**.

Nexus updates itself after that: you'll see a note when a new version is ready.

## 2. Say hello

Nexus opens with a short tour. Type in the box at the bottom and press **Enter**. **Flash**, **Lyte** and **Neodela** work right away on the **free Nexus key**, no API key needed (there's a daily allowance per agent).

- Switch agents with the agent button at the top, **⌘1–⌘5** (Ctrl on Windows), or by typing \`@paragon\` in your message.
- Add an **@feature** to change how it answers, like \`@seek\` (search the web) or \`@studymode\`.

## 3. Turn on what you'll use

Nexus only asks for a permission when a feature needs it:

| Feature | Permission (Mac) | Where to turn it on |
|---|---|---|
| Talk to Nexus, Hey Nexus | Microphone, Speech Recognition | **Settings → Voice** |
| "Look at my screen", Watch & guide me | Screen & System Audio Recording | **Settings → Permissions** |
| Highlight orb, App actions | Accessibility | **Settings → Permissions** |
| Calendar and reminders in the brief and Command Center | Calendars, Reminders | **Settings → Connectors** |

## 4. Sign in (optional, free)

**Settings → Profile → Sign in** with a Nexus account to:
- keep your chats in sync between computers,
- use **N28C** on your phone,
- earn and spend **Cirkts**, add friends and join Shared Spaces,
- use Nexus speech and plans from aArgon3 / Mexel orders.

## 5. Get Nexus on your phone

1. On your computer: **Settings → Phone**: a QR code shows up there.
2. Scan it with your phone's camera and open **N28C**.
3. On iPhone, tap **Share → Add to Home Screen** so it opens like an app.

Your phone can now chat through your computer, study, see Agent Tasks and open the Command Center (the ◉ button).

## 6. Try these

- Press **Alt+Space** anywhere and ask something out loud (**Quick Ask**).
- Say **"go fullscreen"** for the **Command Center**.
- Say **"remind me about this tomorrow at 9"** in any chat.
- Open **☰** at the bottom right for Missions, Agent Tasks, Study, News and more.

Next: **[[Features]]** · **[[Keyboard Shortcuts and Voice Commands]]**`;

// ---------- Agents
const agents = `Nexus is a team. Each agent has its own strengths, voice and orb color, and they know each other by name (they'll suggest a better agent for a job, and Hand-off can pass work between them).

| Agent | Good at | On the free Nexus key |
|---|---|---|
| **Flash** | The fastest answers. Quick questions, math, short rewrites | Yes, unlimited on Standard and Plus plans |
| **Lyte** | Balanced everyday help: studying, writing, explaining | Yes, unlimited on Standard and Plus plans |
| **Neodela** | Deep thinking: long problems, careful reasoning | Yes, with a daily allowance |
| **Paragon** | The agent that does things: tools, apps, web search, your screen and files, connectors | Needs a Pro or Max plan, your own key, or a local model |
| **Solis** | Pictures and creative work | See **Settings → Subscription** |

## Switching agents

- The agent button at the top of the chat window, or **⌘1–⌘5** (Ctrl on Windows).
- Type \`@flash\`, \`@lyte\`, \`@neodela\`, \`@paragon\` or \`@solis\` in a message.
- Say **"Hey Paragon"**, **"Hey Lyte"**… (or just **"Paragon, …"** with "just the name" on in **Settings → Voice**).

## Your own agents

**Settings → Agents → Make your own agent**: a name, an @handle, a color, how it should act, its @features and voice. It runs on Flash, Lyte or Neodela. You can share it with friends.

## Signature orbs

Turn on **Signature orbs** in the Cirkts shop → Orb skins and each agent wears its own look: Solis → Solar, Neodela → Nebula, Flash → Storm, Lyte → Halo, Paragon → Arc Reactor.

## Your own keys and local models

**Settings → Models & keys** lets any agent use your own OpenAI, Anthropic, Google, OpenRouter, DeepSeek (and more) key, or a local model through Ollama or LM Studio.`;

// ---------- Features (from the in-app guide)
const GROUPS = [
  ['Talking to Nexus', ['Hey Nexus', 'Quick Ask and Quick Chat', 'Highlight orb', 'Voice notes', 'Watch & guide me', 'Videos', '@Features', 'Chat tools']],
  ['The Command Center and looks', ['Command Center', 'Orb style and signature orbs', 'Themes and orb skins', 'Accessibility']],
  ['Getting things done', ['Routines, Missions and the Morning Brief', 'Reminders', 'Weekly goals', 'Connectors', 'More connectors', 'Spotify', 'Share to Nexus and the widget', 'Offline queue']],
  ['Organizing', ['Spaces and Projects', 'Memory per Space', 'Mind map', 'Clean up chats']],
  ['Studying', ['Study']],
  ['People and your profile', ['Profile', 'Cirkts', 'People and friends', 'Spaces chat']],
  ['Phone and web', ['N28C phone app', 'Apoji News']],
  ['Plans and keys', ['The free Nexus key', 'Plan limits', 'Subscription', 'Pricing']],
  ['Help and privacy', ['Feedback', 'Crash reports', 'Training', 'User guide', 'The blue App Control icon (macOS 27.3)']]
];
function featuresPage() {
  const by = new Map(FEATURES.filter(f => !hidden(f[0]) && !hidden(f[1]) && f[1]).map(f => [f[0], f[1]]));
  const used = new Set(), out = [`Everything Nexus '28 ${V} can do, grouped. This page is made from the app's own help (the **?** button), so it always matches the version you have.\n\n**Jump to:** ${GROUPS.map(([g]) => `[${g}](#${g.toLowerCase().replace(/[^a-z0-9 -]/g, '').replace(/ /g, '-')})`).join(' · ')}`];
  for (const [g, names] of GROUPS) {
    const items = names.filter(n => by.has(n)); if (!items.length) continue;
    out.push(`## ${g}\n\n${items.map(n => { used.add(n); return `### ${n}\n${fmt(by.get(n))}`; }).join('\n\n')}`);
  }
  const rest = [...by.keys()].filter(n => !used.has(n) && n !== 'Agents');
  if (rest.length) out.push(`## More\n\n${rest.map(n => `### ${n}\n${fmt(by.get(n))}`).join('\n\n')}`);
  out.push('Something missing or out of date? [Open an issue](https://github.com/apojidelegraphics/Nexus-28/issues).');
  return out.join('\n\n');
}

// ---------- Shortcuts and voice
const key = (k, d) => { const m = store.match(new RegExp(`${k}: '([^']+)'`)); return (m ? m[1] : d).replace('CommandOrControl', 'Cmd/Ctrl'); };
const shortcuts = `## Anywhere on your computer

These work even when Nexus is in the background. Change them in **Settings → General → Keyboard shortcuts**.

| Keys | What it does |
|---|---|
| \`${key('hotkeyToggle', '')}\` | Show or hide the chat window |
| \`${key('hotkeyQuick', '')}\` | Quick Ask: talk to Nexus from anywhere |
| \`${key('hotkeyQuickChat', '')}\` | Quick Chat: a small chat that stays on top |
| \`${key('hotkeyScreen', '')}\` | Ask about the window you're using (attaches a screenshot) |
| \`${key('hotkeyExplain', '')}\` | Explain, rewrite or translate the text you highlighted |
| \`${key('hotkeyJot', '')}\` | Jot a quick note |
| \`${key('hotkeyCommand', '')}\` | Open or close the Command Center |
| \`${key('hotkeyPauseSpeech', '')}\` | Pause or resume Nexus while it talks |

(On a Mac, **Alt** is the **Option ⌥** key.)

## In the chat window

| Keys | What it does |
|---|---|
| \`⌘N\` | New chat |
| \`⌘K\` | Search everything: chats, actions, settings |
| \`⌘1\`–\`⌘5\` | Switch agent |
| \`⌘R\` | Regenerate the last reply |
| \`⌘B\` | OmniBrief (short answers) on or off |
| \`⌘D\` | Dictate a message |
| \`⌘F\` | Find in this chat |
| \`Enter\` / \`Shift+Enter\` | Send / new line |
| \`Esc\` | Stop the answer, or hide the window |

On Windows, use **Ctrl** instead of **⌘**.

## In the Command Center

| Keys | What it does |
|---|---|
| \`Space\` | Talk |
| \`P\` | Pause or resume talking |
| \`L\` | Settings and layout |
| \`M\` | Sounds on or off |
| \`A\` | Ambient mode (just the orb and a clock) |
| \`?\` | How to use it |
| \`Esc\` | Exit |
| Drag a panel's title | Move it; it snaps into place |

## Voice

| Say | What happens |
|---|---|
| "Hey Nexus" | Starts listening (turn it on in **Settings → Voice**) |
| "Hey Paragon", "Hey Lyte", "Hey Flash"… | Starts listening, already switched to that agent |
| "Paragon, …" | The same, with **Wake word → "Hey … or just the name"** |
| "Bye", "That's all", "Never mind" | Ends the conversation |
| "Stop", "Wait" (while it talks) | Interrupts it |
| "Go fullscreen" / "Exit fullscreen" | Opens / closes the Command Center |
| "Remind me about this tomorrow at 9" | Brings the chat back then |
| "My goal this week is …" | Adds a weekly goal |
| "Remember that …" / "Remember everywhere that …" | Saves a memory for this Space / every chat |
| "Watch this window and tell me when …" | Starts Watch mode |
| "Good morning" | Reads your Morning Brief |

## N28C (phone)

- Tap the orb in the Command Center (◉) to talk; swipe up on it to open the chat on your computer.
- In Talk mode, say "bye" to stop.`;

// ---------- Troubleshooting
const trouble = `## Nexus can't see my screen (Mac)

After an update, macOS can stop trusting Nexus for Screen Recording even though the switch still looks on.

1. When Nexus says it can't see your screen, click **Fix it**. (Or run \`tccutil reset ScreenCapture com.apojidelegraphics.nexus\` in Terminal.)
2. In the window that opens (**System Settings → Privacy & Security → Screen & System Audio Recording**), turn **Nexus '28** back on.
3. Quit and reopen Nexus.

If it still doesn't work, remove Nexus '28 from that list with **−**, add it back with **+**, and reopen Nexus.

## A blue icon with a number appeared in my menu bar (macOS 27.3)

That's macOS's **App Control** indicator: it shows when an app controls another app (Nexus does when it looks at your screen, uses App actions or Watch & guide me). It's harmless. To hide just the icon on macOS 27.3 beta 3 and later, run these in Terminal, then log out and back in:

\`\`\`
defaults write com.apple.liveactivitiesd AppAuthorizationRecords -dict-add com.apple.accessibility.AXVisualSupportAgent -int 0
defaults -currentHost write com.apple.accessibility.AXVisualSupportAgent "NSStatusItem VisibleCC Item-0" -bool false
\`\`\`

To bring it back, run the same commands with \`1\` and \`true\`. Hiding it changes no permissions.

## N28C says my computer is offline

- Make sure Nexus is open on your computer and you're signed in to the same account on both.
- Your computer checks in every 2 minutes (every 15 seconds while N28C's Command Center is open), and right after it wakes up or gets back online. N28C waits 5 minutes before calling it offline.
- With more than one computer, tap the computer name at the top of N28C and pick **Auto** or the one that's on.

## "Hey Nexus" doesn't hear me

- **Settings → Voice**: make sure Hey Nexus is on. The panel shows what it last heard and how sure it was.
- **Mac**: allow Microphone and Speech Recognition for Nexus '28 in **System Settings → Privacy & Security**.
- **Windows**: it listens with Nexus speech (sign in, or add a Groq or OpenAI key). **Copy diagnostics** helps when you report it.
- Lyte and Solis are often heard as "light" and "solace": say **"Hey Lyte"**, not just "Lyte".

## The Morning Brief is missing parts

The brief notes what it couldn't include at the bottom. Common fixes:
- **Weather**: set your city in **Settings → Personal**.
- **Calendar / reminders**: turn on Apple Calendar and Reminders in **Settings → Connectors**.
- **Headlines**: pick topics in **Settings → Routines → Morning Brief**.

## Nexus says I'm out of free chats

The free Nexus key has a daily allowance per agent. Flash is unlimited on Standard and Plus plans, and Pro and Max make everything unlimited. Or add your own key in **Settings → Models & keys**.

## An update didn't install

Nexus checks for updates on start and every few hours. **Settings → General → Updates → Check now**, or download the newest version from the [releases page](${REL}/latest) and install it over the old one. Your chats and settings stay.

## Something crashed

With **Crash reports** on (**Settings → General**), the Apoji Team already got the error (never your chats, keys or files). To tell us more, use **Settings → General → Feedback** or [open an issue](https://github.com/apojidelegraphics/Nexus-28/issues).

## Still stuck?

Ask any agent: "how do I …?" questions are answered from Nexus's own guide. Or read the [illustrated user guide](${SITE}/guide/).`;

// ---------- Release History (from changes.json)
function releases() {
  const majors = new Map();
  for (const c of changes) { const m = String(c.version).split('.').slice(0, 2).join('.'); if (!majors.has(m)) majors.set(m, []); majors.get(m).push(c); }
  const toc = [...majors.keys()].map(m => `[${m}](#nexus-28-${m.replace(/\./g, '')})`).join(' · ');
  const out = [`Every version of Nexus '28, newest first (${changes.length} releases). Downloads for each are on the [releases page](${REL}).\n\n**Jump to:** ${toc}`];
  for (const [m, list] of majors) {
    out.push(`## Nexus '28 ${m}\n\n${list.map(c => `### ${c.version}${c.date ? ` · ${c.date}` : ''}\n**${String(c.title || '').trim()}**\n\n${(c.highlights || []).filter(h => !hidden(h)).map(h => `- ${noWiki(h)}`).join('\n')}`).join('\n\n')}`);
  }
  return out.join('\n\n');
}

// ---------- For Developers
const dev = `Nexus '28 is an **Electron** app (\`main.js\` + windows in \`renderer/\`), a small Swift helper for the Mac (\`native/\`), web apps on GitHub Pages (\`docs/\`), and **Supabase** for accounts, sync and the free key.

## The repo

| Folder | What's in it |
|---|---|
| \`main.js\`, \`preload.js\` | The main process and the bridge to the windows |
| \`src/\` | Everything that doesn't need a window: agents, providers, voice, study, missions, the Command Center's data, the brief… |
| \`renderer/\` | The windows: chat (\`index.html\`/\`hud.js\`), Quick Ask, Quick Chat, Command Center, Settings, the orb |
| \`native/\` | \`NexusCore.swift\` (speech, wake word, calendar, OCR), \`Brightness.swift\`, \`Thermal.swift\` |
| \`docs/\` | GitHub Pages: \`companion/\` (N28C), \`try/\` (Test Run), \`news/\` (Apoji News), \`guide/\`, \`whats-new/\` |
| \`supabase/\` | One SQL file per release (\`nexus-vX.Y.Z.sql\`) and the Edge Functions |
| \`test/\` | Unit tests (\`vNNN.test.js\`) and Electron smoke tests (\`*-smoke.js\`) |

## Run it

\`\`\`
npm install
npm run build:helper     # Mac only: the Swift helper (speech, wake word, calendar)
npm start
\`\`\`

## Test it

\`\`\`
npm test                 # every unit test (fast)
npm run smokes           # the real app with a fake helper and mock servers (Linux: xvfb-run -a npm run smokes)
npm run smoke:command    # just one of them
\`\`\`

Every push runs the tests on Mac, Windows and Linux (\`.github/workflows/tests.yml\`).

## Shared files

Some files are shared between the app, N28C, Test Run and Apoji Admin. Edit the original in \`renderer/\`, then:

\`\`\`
npm run sync:companion   # copies orb.js, widgets.js, cosmetics.js… into docs/companion
\`\`\`

## Make a release

1. Bump \`version\` in \`package.json\` and add an entry at the top of \`docs/whats-new/changes.json\`.
2. \`node scripts/build-feed.js\` (the RSS feed) and \`npm test\`.
3. Run the release's SQL file in the Supabase SQL editor if there is one.
4. Commit, push, then tag:
   \`\`\`
   git tag vX.Y.Z && git push origin vX.Y.Z
   \`\`\`
   The tag runs \`.github/workflows/release.yml\`: it builds the Mac \`.dmg\`/\`.zip\` and the Windows installer and publishes the GitHub release that the in-app updater reads. Tags with a dash (\`v4.9.0-beta.1\`) are betas.
5. If GitHub doesn't start the release, push the tag again:
   \`\`\`
   git push origin :refs/tags/vX.Y.Z && git push origin vX.Y.Z
   \`\`\`
6. Update this wiki: \`npm run wiki\`, then push the wiki repo (below).

## Update the wiki

This wiki is made by \`scripts/build-wiki.js\` from the in-app guide, the changelog and the settings defaults.

\`\`\`
git clone https://github.com/apojidelegraphics/Nexus-28.wiki.git ../Nexus-28.wiki   # once
npm run wiki
cd ../Nexus-28.wiki && git add -A && git commit -m "Wiki for vX.Y.Z" && git push
\`\`\`

## Embed Nexus on a site

**Settings → Developers** makes a snippet for a chat box or button on your own site. See [DEVELOPERS.md](https://github.com/apojidelegraphics/Nexus-28/blob/main/docs/DEVELOPERS.md).`;

const sidebar = `**[[Home]]**

**Using Nexus**
- [[Getting Started]]
- [[Agents]]
- [[Features]]
- [[Keyboard Shortcuts and Voice Commands]]
- [[Troubleshooting]]

**Releases**
- [[Release History]]
- [Download ${V}](${REL}/latest)

**Building Nexus**
- [[For Developers]]

**Elsewhere**
- [User guide](${SITE}/guide/)
- [Apoji News](${SITE}/news/)
- [N28C](${SITE}/companion/)
- [Test Run](${SITE}/try/)`;

const PAGES = {
  'Home.md': page("Nexus '28", home),
  'Getting-Started.md': page('Getting Started', start),
  'Agents.md': page('Agents', agents),
  'Features.md': page('Features', featuresPage()),
  'Keyboard-Shortcuts-and-Voice-Commands.md': page('Keyboard Shortcuts and Voice Commands', shortcuts),
  'Troubleshooting.md': page('Troubleshooting', trouble),
  'Release-History.md': page('Release History', releases()),
  'For-Developers.md': page('For Developers', dev),
  '_Sidebar.md': sidebar + '\n',
  '_Footer.md': `Nexus '28 ${V} · [Download](${REL}/latest) · [Report a problem](https://github.com/apojidelegraphics/Nexus-28/issues) · © Apoji Delegraphics · Apoji Group\n`
};

function build(outDir) {
  fs.mkdirSync(outDir, { recursive: true });
  for (const [f, body] of Object.entries(PAGES)) {
    if (hidden(body)) throw new Error(`${f} mentions a hidden agent`);
    fs.writeFileSync(path.join(outDir, f), body);
  }
  return Object.keys(PAGES);
}
module.exports = { build, PAGES, GROUPS };
if (require.main === module) {
  const arg = process.argv[2], sib = path.join(root, '..', 'Nexus-28.wiki');
  const out = arg ? path.resolve(arg) : fs.existsSync(path.join(sib, '.git')) ? sib : path.join(root, 'wiki-out');
  const files = build(out);
  console.log(`Wiki for ${V}: ${files.length} pages → ${out}`);
}
