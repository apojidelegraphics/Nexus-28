-- Apoji_News article: Nexus '28 4.6 (run in the NEXUS Supabase project, after nexus-v4.6.0.sql)
-- The pictures live in the Nexus-28 repo (docs/news/img/2026-12-nexus-28/): push them with this release so they show up.
-- Safe to run again: it updates the same article (slug nexus-28-4-6-the-story).
insert into public.articles (slug, title, summary, body, images, category, tags, pinned, status, publish_at, reading_minutes, version, author)
values ($q$nexus-28-4-6-the-story$q$, $q$Nexus '28 4.6: from a website to every screen you own$q$, $q$The biggest Nexus release yet, and the road that led here: from Nexus.AI on the web to a crew of five agents on Mac, Windows, your phone and your home server. Plus how the website lives on, Apoji Admin, and the new aARgon3 and Mexel with Synthara.$q$, $q$<p>Nexus started as a website. Today it's a desktop app for Mac and Windows, a phone app, a browser version and a home server, with five agents that know each other by name. Nexus '28 4.6 is the biggest release yet, so here's what's in it, how we got here, and where everything around it fits: Apoji_News, Apoji Admin, aARgon3 and Mexel.</p>

<h2>From Nexus.AI to Nexus '28</h2>
<p>Apoji Delegraphics joined the AI race in February 2025. A month later we unveiled <strong>Nexus.AI</strong>, a chat assistant in a sci-fi terminal on the web. The models came fast that spring: Nexus -1.9 Dahrk, Nexus -2.6 Lyte, Nexus -7.8 Myst and Nexus -9.2 Hailos, with Gladius, Synthara and Monra beside them.</p>
<p>Summer 2025 brought the -27 family. Nexus -27 Armerad and -27 Lyte arrived on LentOS 27 in July, then Nexus.AI v0.27. Nexus -27 Sonoma added Monolog and Study Mode in October, and Nexus -27 Denali brought serious coding in December.</p>
<p>On June 22, 2026 we launched <strong>Nexus '28</strong> on the web, with a new trio: <strong>Flash</strong>, <strong>Lyte</strong> and <strong>Neodela</strong>. In July we released <strong>aARgon3 and Mexel</strong> (more on them below). This fall Nexus '28 left the browser: first as a Mac app in the menu bar, then on phones with N28C, then on Windows.</p>
<p>(image-2)</p>

<h2>Your AI crew, one keystroke away</h2>
<p>Nexus '28 lives in your Mac's menu bar or your PC's system tray. You don't pick a model from a list. You <strong>@mention an agent</strong> and it stays with you until you @mention another:</p>
<ul>
<li><strong>@flash</strong>: instant and clear, free and unlimited.</li>
<li><strong>@lyte</strong>: edge-fast for everyday questions.</li>
<li><strong>@neodela</strong>: deep intelligence for the hard stuff.</li>
<li><strong>@solis</strong>: creative and worldbuilding intelligence.</li>
<li><strong>@paragon</strong>: the agentic flagship. It reads your calendar, checks the weather, searches the web, plays your music and gets things done.</li>
</ul>
<p>Every agent works for free on the built-in <strong>Nexus key</strong>, which runs free models only. You can also use your own key from any of the supported providers, or a local model on your own computer. A plan only adds bigger limits and Paragon on the Nexus key.</p>
<p>(image-3)</p>
<p>Agents can call in the classic <strong>@features</strong> from the old Nexus (@Seek, @Cognition, @Integrate and many more). Since 4.4.4 they also know each other: ask Neodela about Lyte and you'll get a real answer. Answers can carry <strong>widgets</strong> such as timelines, tables, comparisons, flashcards and quizzes, and you can see what an agent did along the way.</p>
<p>(image-4)</p>
<p>(image-5)</p>

<h2>What else Nexus '28 can do</h2>
<ul>
<li><strong>Study</strong>: flashcards that work offline, quizzes, 2-minute bursts, classes with a code, a report card and a weekly Wrapped.</li>
<li><strong>Get things done</strong>: missions, huddles and debates between agents, Write, meeting notes, reminders on any chat, weekly goals, routines, a mind map of your chats, and memory you control.</li>
<li><strong>See and hear</strong>: "Hey Nexus" and real conversations by voice, show it your screen, and Watch &amp; guide me (step-by-step help on your own screen).</li>
<li><strong>Make it yours</strong>: themes, orb skins, a see-through window, desktop widgets, profiles with frames and banners, friends, Spaces chat, quests and the Cirkts shop.</li>
<li><strong>Connect it</strong>: connectors for tools like Claude Code, Spotify and Apple Music, eight AI providers, local models, and the Agent Builder to make your own agents.</li>
</ul>
<p>(image-10)</p>

<h2>Agent Tasks and the Nexus Terminal</h2>
<p>Give an agent a job and a time ("start a task for 10 minutes with Neodela") and it runs in the <strong>Agent Tasks</strong> window while you keep working. Each agent works at its own pace: Flash finishes early, Neodela takes its time. With <strong>Hand-off Delegation</strong> on, a new task starts by itself whenever one ends. You can start tasks from your phone too.</p>
<p>(image-6)</p>
<p>The <strong>Nexus Terminal</strong> is pure fun: type anything and it "hacks" for you. It has scans, open ports, firewall breaches, matrix rain, a monitor and an Auto mode, all in your Nexus theme.</p>
<p>(image-7)</p>

<h2>New in 4.5 and 4.6: Nexus at Home</h2>
<p>Nexus 4.5 turned one computer into a <strong>home server</strong> for the whole household:</p>
<ul>
<li><strong>Shared local models</strong> that every computer and phone at home can use.</li>
<li><strong>Always-on agents</strong> that never touch the Nexus keys.</li>
<li><strong>Home backups</strong>.</li>
<li>A <strong>family hub</strong>.</li>
<li>For people who want everything at home, a <strong>Home Supabase</strong> option (we provide the SQL).</li>
<li>A high-beta <strong>smart home</strong> section.</li>
</ul>
<p>A Safari extension also arrived.</p>
<p>(image-8)</p>
<p>Nexus 4.6 brought Apoji_News back with What's New inside it, put news inside the app (☰ → News) and fixed the Windows window for good.</p>

<h2>N28C: Nexus on your phone</h2>
<p><strong>N28C</strong> puts Nexus on your phone. Chat with your agents, see your chats, review flashcards, start missions and Agent Tasks, and send things to your Mac or PC. Scan a QR code in Settings and it's linked. It keeps both your Mac and your PC in "Your computers" even when one is offline.</p>
<p>(image-9)</p>

<h2>How the website lives on</h2>
<p>The website where it all started never went away. It became three things:</p>
<ul>
<li><strong>Test Run</strong>: Nexus '28 in any browser for when you can't install the app, with Flash, Lyte, Neodela, their @features, web search and saved chats. Try it as a guest, or sign in with the same account as the app.</li>
<li><strong>The classic models</strong>: the original Nexus assistants are still in the agent menu, wherever you like to put them.</li>
<li><strong>Apoji_News</strong>: the stories behind every model live here in the archive.</li>
</ul>
<p>(image-11)</p>
<p>Apoji_News itself is new again. It has a front page, a full-width reader, every Nexus update on one timeline, saving with groups, highlights and notes, one RSS feed, and <strong>Gladius o28</strong>, the historian. Gladius can summarize the post you're reading or answer questions about the whole archive, with 55 free questions a day.</p>
<p>(image-12)</p>

<h2>Apoji Admin: how the team runs it all</h2>
<p><strong>Apoji Admin</strong> is the Apoji Team's own app. It's where we:</p>
<ul>
<li>talk in an encrypted team chat, and keep tasks, notes and Team Files (from Dropbox)</li>
<li>handle access requests, beta testers, feedback and reports</li>
<li>turn features on and off, run tests, and order and tune every agent (classic ones included)</li>
<li>post announcements and broadcasts, schedule maintenance and keep the status page honest</li>
</ul>
<p>Every article you read here is written on its <strong>News</strong> page.</p>
<p>(image-13)</p>
<p>The <strong>Mexel</strong> page is where the team watches the money side: sales, orders, promotion codes and the clock. Alongside it sits <strong>Monra '28</strong>, our operations AI and a new version of an old friend. Monra reads the live state of Nexus and Mexel and opens with the key numbers (OmniBrief). Then it says what to do next (Proactix). Personal details are removed before Monra ever sees anything.</p>
<p>(image-14)</p>
<p>(image-15)</p>

<h2>aARgon3 and Mexel, rebuilt</h2>
<p>When we unveiled aARgon3 and Mexel in July, they were our first billing and analytics suite. Today <strong>aARgon3</strong> is the money side of Apoji, rebuilt in the Nexus '28 style:</p>
<ul>
<li>a public <strong>store</strong> where you pick a plan</li>
<li>a <strong>staff terminal</strong> for the team, on the web and as a desktop app for Mac and Windows</li>
</ul>
<p>(image-21)</p>
<p>Plans are simple. <strong>Personal</strong> plans run from $6 to $59 a month for one or two people. <strong>Business</strong> plans run from $29 to $299 for five to seven people. <strong>Enterprise</strong> is priced by quote. Your tier decides which agents come with it, and yearly billing gets you two months free.</p>
<p>The store also has:</p>
<ul>
<li>gifts of 1, 3, 6 or 12 months</li>
<li>referral codes that give both people a free month</li>
<li>deals that apply themselves</li>
<li>an order page where you can change your plan, pause it, update your card and get receipts</li>
</ul>
<p>(image-17)</p>
<p>For the team, the terminal covers selling (with a QR code to pay), orders, custom orders and Enterprise quotes. It also handles promotion codes and deals, clocking in and out, schedules, timesheets and team points. A sales dashboard shows the store at a glance. Staff sign in with their Nexus account, and their Nexus profile picture and frame show up there too.</p>
<p>(image-18)</p>
<p>(image-19)</p>
<p>(image-20)</p>
<p><strong>Mexel</strong> is the business view of all of this, and it now lives inside Apoji Admin. New in aARgon3 2.7 is a returning favourite: <strong>Synthara v28 Jubilance</strong>. It's the calm, warm guide behind the ◈ button in the terminal and "Ask Synthara" on the store. Synthara helps staff with orders and helps customers find the right plan, on the free Nexus key. It only ever sees totals and counts: never names, order numbers or shifts. The team tunes it from Apoji Admin.</p>
<p>(image-16)</p>

<h2>What's next</h2>
<p>Nexus went from a web page to a crew of agents on every screen in about a year and a half, and we're nowhere near done. Every update lands right here on Apoji_News the day it ships. Download Nexus '28 for Mac or Windows, or try it in your browser with Test Run. Tell us what you'd like to see next.</p>
<p><em>Screenshots show example data.</em></p>$q$, $q$[{"url": "https://apojidelegraphics.github.io/Nexus-28/news/img/2026-12-nexus-28/cover-chat.webp", "type": "image", "alt": "Nexus '28 on a Mac: Neodela helps plan an essay", "caption": "Nexus '28 on a Mac, with the agent orb and your chats"}, {"url": "https://apojidelegraphics.github.io/Nexus-28/news/img/2026-12-nexus-28/site.webp", "type": "image", "alt": "The Nexus '28 website", "caption": "Nexus '28: your AI crew, one keystroke away"}, {"url": "https://apojidelegraphics.github.io/Nexus-28/news/img/2026-12-nexus-28/mention.webp", "type": "image", "alt": "The @mention menu with Solis, Paragon, Neodela, Lyte and Flash", "caption": "@mention an agent; the classic @features are right below"}, {"url": "https://apojidelegraphics.github.io/Nexus-28/news/img/2026-12-nexus-28/widgets.webp", "type": "image", "alt": "An answer with a timeline widget", "caption": "Answers can carry widgets, like this timeline of July 1914"}, {"url": "https://apojidelegraphics.github.io/Nexus-28/news/img/2026-12-nexus-28/flashcards.webp", "type": "image", "alt": "Flashcards made by Neodela", "caption": "Study: flashcards straight from a chat"}, {"url": "https://apojidelegraphics.github.io/Nexus-28/news/img/2026-12-nexus-28/agent-tasks.webp", "type": "image", "alt": "The Agent Tasks window with four agents working", "caption": "Agent Tasks: Flash, Lyte, Neodela and Solis at work, each at its own pace"}, {"url": "https://apojidelegraphics.github.io/Nexus-28/news/img/2026-12-nexus-28/terminal.webp", "type": "image", "alt": "The Nexus Terminal", "caption": "The Nexus Terminal: type anything and watch it hack"}, {"url": "https://apojidelegraphics.github.io/Nexus-28/news/img/2026-12-nexus-28/nexus-at-home.webp", "type": "image", "alt": "Settings, Home: Home Server, shared models, always-on agents, backups, family hub", "caption": "Nexus at Home: one computer serves the whole household"}, {"url": "https://apojidelegraphics.github.io/Nexus-28/news/img/2026-12-nexus-28/n28c.webp", "type": "image", "alt": "Settings, Phone: link N28C with a QR code", "caption": "Link N28C with a QR code"}, {"url": "https://apojidelegraphics.github.io/Nexus-28/news/img/2026-12-nexus-28/profile.webp", "type": "image", "alt": "A Nexus profile with a banner, frame and Cirkts", "caption": "Profiles, frames, banners and Cirkts"}, {"url": "https://apojidelegraphics.github.io/Nexus-28/news/img/2026-12-nexus-28/test-run.webp", "type": "image", "alt": "Test Run sign-in page", "caption": "Test Run: Nexus '28 in any browser"}, {"url": "https://apojidelegraphics.github.io/Nexus-28/news/img/2026-12-nexus-28/apoji-news.webp", "type": "image", "alt": "The Apoji_News front page", "caption": "Apoji_News: stories and every Nexus update in one place"}, {"url": "https://apojidelegraphics.github.io/Nexus-28/news/img/2026-12-nexus-28/admin-news.webp", "type": "image", "alt": "Apoji Admin News page", "caption": "Apoji Admin: where every Apoji_News article is written"}, {"url": "https://apojidelegraphics.github.io/Nexus-28/news/img/2026-12-nexus-28/admin-mexel.webp", "type": "image", "alt": "Apoji Admin Mexel sales page", "caption": "Mexel in Apoji Admin: revenue, orders and subscriptions"}, {"url": "https://apojidelegraphics.github.io/Nexus-28/news/img/2026-12-nexus-28/admin-monra.webp", "type": "image", "alt": "Monra '28 answering in Apoji Admin", "caption": "Monra '28: OmniBrief first, then Proactix"}, {"url": "https://apojidelegraphics.github.io/Nexus-28/news/img/2026-12-nexus-28/admin-synthara.webp", "type": "image", "alt": "Synthara settings and a test chat in Apoji Admin", "caption": "Synthara v28 Jubilance, tuned from Apoji Admin"}, {"url": "https://apojidelegraphics.github.io/Nexus-28/news/img/2026-12-nexus-28/aargon3-store.webp", "type": "image", "alt": "aARgon3 store plans", "caption": "The aARgon3 store: one price, everything included"}, {"url": "https://apojidelegraphics.github.io/Nexus-28/news/img/2026-12-nexus-28/aargon3-today.webp", "type": "image", "alt": "aARgon3 terminal Today page", "caption": "The aARgon3 terminal: today's sales and who's on the clock"}, {"url": "https://apojidelegraphics.github.io/Nexus-28/news/img/2026-12-nexus-28/aargon3-sales.webp", "type": "image", "alt": "aARgon3 Sales page", "caption": "Sales by plan, tier and where it was sold"}, {"url": "https://apojidelegraphics.github.io/Nexus-28/news/img/2026-12-nexus-28/aargon3-quote.webp", "type": "image", "alt": "aARgon3 custom order builder", "caption": "Custom orders and Enterprise quotes"}, {"url": "https://apojidelegraphics.github.io/Nexus-28/news/img/2026-12-nexus-28/aargon3-mexel-2026.webp", "type": "image", "alt": "aARgon3 and Mexel icons", "caption": "aARgon3 and Mexel, from the July 2026 unveiling"}]$q$::jsonb,
  'Launch', array['Nexus ''28','4.6','Apoji Admin','aARgon3','Mexel','history'], true, 'published', now(), 7, '4.6.1', 'Apoji_News')
on conflict (slug) do update set title = excluded.title, summary = excluded.summary, body = excluded.body, images = excluded.images, category = excluded.category,
  tags = excluded.tags, pinned = excluded.pinned, status = excluded.status, reading_minutes = excluded.reading_minutes, version = excluded.version, author = excluded.author, updated_at = now();
