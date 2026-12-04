// Nexus voice layer: NexusCore helper (on-device STT + Apple Foundation Models), macOS `say`
// (uses the System Voice, which can be a Siri voice), and ElevenLabs / OpenAI cloud speech.
const { spawn, execFile } = require('child_process');
const EventEmitter = require('events');
const fs = require('fs');

// ---------------- NexusCore helper process
class Helper extends EventEmitter {
  // binPath: the Mac's Swift helper. On Windows (3.5) pass { script } instead: src/winhelper.js, run by Electron as Node.
  constructor(binPath, { script = '', node = process.execPath } = {}) {
    super();
    this.binPath = binPath; this.script = script; this.node = node;
    this.proc = null;
    this.buf = '';
  }
  available() { try { if (this.script) { fs.accessSync(this.script); return true; } fs.accessSync(this.binPath, fs.constants.X_OK); return true; } catch { return false; } }
  ensure() {
    if (this.proc) return true;
    if (!this.available()) return false;
    this.proc = this.script ? spawn(this.node, [this.script], { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true, env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } })
      : spawn(this.binPath, [], { stdio: ['pipe', 'pipe', 'pipe'] });
    this.proc.stdout.setEncoding('utf8');
    this.proc.stdout.on('data', d => {
      this.buf += d;
      let i;
      while ((i = this.buf.indexOf('\n')) !== -1) {
        const line = this.buf.slice(0, i).trim();
        this.buf = this.buf.slice(i + 1);
        if (!line) continue;
        try { this.emit('event', JSON.parse(line)); } catch {}
      }
    });
    this.proc.stderr.on('data', () => {});
    this.proc.on('exit', code => {
      this.proc = null; this.buf = '';
      this.emit('exit', code);
    });
    this.proc.stdin.on('error', () => {});
    return true;
  }
  send(obj) {
    if (!this.ensure()) return false;
    this.proc.stdin.write(JSON.stringify(obj) + '\n');
    return true;
  }
  // One-shot request: resolves with the first event for `id` whose type is in `types`.
  request(obj, types, timeoutMs = 60000) {
    return new Promise((resolve, reject) => {
      if (!this.send(obj)) return reject(new Error('NexusCore helper is not built. Run: npm run build:helper'));
      const onEvent = ev => {
        const sameId = ev.id === obj.id || (obj.cmd === 'info' && ev.event === 'info' && ev.id === undefined);
        if (!sameId || !types.includes(ev.event) && ev.event !== 'error') return;
        cleanup();
        ev.event === 'error' ? reject(new Error(ev.error)) : resolve(ev);
      };
      const onExit = () => { cleanup(); reject(new Error('NexusCore helper stopped unexpectedly.')); };
      const timer = setTimeout(() => { cleanup(); reject(new Error('NexusCore helper timed out.')); }, timeoutMs);
      const cleanup = () => { clearTimeout(timer); this.off('event', onEvent); this.off('exit', onExit); };
      this.on('event', onEvent); this.once('exit', onExit);
    });
  }
  async info() {
    if (!this.available()) return { built: false };
    try {
      const ev = await this.request({ cmd: 'info', id: 'info' }, ['info'], 5000);
      return { built: true, stt: !!ev.stt, eventkit: !!ev.eventkit, wake: !!ev.wake, screen: !!ev.screen, ax: !!ev.ax, transcribeFile: !!ev.transcribeFile, selwatch: !!ev.selwatch, perms: !!ev.perms, version: ev.version || (ev.eventkit ? 3 : 2), fm: ev.fm };
    } catch (e) { return { built: true, error: e.message }; }
  }
  kill() { this.proc?.kill(); }
}

// Flatten a chat into a single prompt for Apple Foundation Models (small context window).
function fmPrompt(messages) {
  return messages.slice(-6).map(m => `${m.role === 'assistant' ? 'Assistant' : 'User'}: ${m.content}`).join('\n\n').slice(-6000) + '\n\nAssistant:';
}

// ---------------- Speakable text
// 4.4.4: cleaner speech. Emoji, markdown, tables, code and symbols are turned into what a person would say (that's what
// made replies sound wrong: "smiling face", "dash dash", "arrow", "(code omitted)"), and macOS `say`'s [[commands]] can't
// sneak in. Lines (headings, list items, table rows) still end with a short pause.
const SAY_WORDS = [[/\be\.g\.,?/gi, 'for example,'], [/\bi\.e\.,?/gi, 'that is,'], [/\bvs\.?(?=\s)/gi, 'versus'], [/\betc\./gi, 'etcetera.'], [/\bw\/o\b/gi, 'without'], [/\bw\/(?=\s)/gi, 'with']];
function speakable(md) {
  let t = String(md || '').replace(/\r\n?/g, '\n');
  t = t.replace(/```[\s\S]*?(```|$)/g, '\nThe code is on screen.\n')
    .replace(/`([^`\n]+)`/g, (_m, c) => c.replace(/\(\)$/, '').replace(/[_/]+/g, ' '))
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/<?https?:\/\/[^\s)>]+>?/g, 'a link')
    .replace(/\[\[[^\]]*\]\]/g, ' ').replace(/\[\[|\]\]/g, ' ')
    .replace(/[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{FE0F}\u{200D}\u{20E3}]/gu, '')
    .replace(/^[ \t]*(?:[-*_=]\s*){3,}$/gm, '')       // --- rules
    .replace(/^[\s:|-]+$/gm, '')                      // table separators
    .replace(/^[ \t]*\|(.*)\|?[ \t]*$/gm, (_m, row) => row.split('|').map(c => c.trim()).filter(Boolean).join(', '))
    .replace(/^(#{1,6}[ \t]+|[ \t]*(?:[-*+•]|\d+[.)])[ \t]+|[ \t]*>[ \t]?)?(.+?)[ \t]*$/gm, (_m, _p, line) => /[.!?:;…]$/.test(line) ? line : line + '.');
  for (const [re, w] of SAY_WORDS) t = t.replace(re, w);
  t = t.replace(/(\d)\s*%/g, '$1 percent')
    .replace(/\s(?:->|=>|→|⟶)\s?/g, ' to ').replace(/(?:->|=>|→)/g, ' to ')
    .replace(/(^|\s)[~≈](?=\d)/g, '$1about ')
    .replace(/(\d)\s?[×x]\s?(\d)/g, '$1 by $2')
    .replace(/\s&\s/g, ' and ')
    .replace(/(^|\s)#(\d)/g, '$1number $2')
    .replace(/(^|\s)@(\w)/g, '$1$2')
    .replace(/([A-Za-z])\/(?=[A-Za-z])/g, '$1 ')
    .replace(/'(\d\d)\b/g, '$1')                      // Nexus '28 → Nexus 28
    .replace(/\s*[—–]\s*/g, ', ')
    .replace(/\s*\(([^()]{1,200})\)/g, ', $1,')       // (an aside) → a short pause either side
    .replace(/[*_~>#|\\^]/g, ' ')
    .replace(/\s*\n+\s*/g, ' ')
    .replace(/\.{2,}(?!\.)/g, '.')
    .replace(/\s+([,.!?;:])/g, '$1')
    .replace(/,{2,}/g, ',')
    .replace(/([.!?:;]),+/g, '$1').replace(/,+([.!?:;])/g, '$1').replace(/^[,\s]+|,\s*$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return t;
}
// 4.4.4: split spoken text at sentence ends into pieces, so cloud voices start quickly (a short first piece) and long
// replies don't hit the engines' length limits (they cut off or failed). Never splits inside a sentence unless a
// sentence alone is too long, then at a comma or a space.
function speechChunks(text, { first = 220, max = 1400 } = {}) {
  const parts = String(text || '').match(/[^.!?…]+(?:[.!?…]+["')\]]*|$)\s*/g) || [];
  const out = []; let cur = '';
  const limit = () => out.length ? max : first;
  const push = () => { if (cur.trim()) out.push(cur.trim()); cur = ''; };
  for (let s of parts) {
    while (s.length > max) {   // one very long sentence
      let cut = s.lastIndexOf(', ', max); if (cut < max / 2) cut = s.lastIndexOf(' ', max); if (cut < 1) cut = max;
      push(); out.push(s.slice(0, cut + 1).trim()); s = s.slice(cut + 1);
    }
    if (cur && (cur + s).length > limit()) push();
    cur += s;
  }
  push();
  return out;
}

// ---------------- macOS `say` (3.5: on Windows, the same through Windows' own voices, System.Speech)
let sayProc = null;
function sayCommand() { return process.env.NEXUS_SAY_BIN || 'say'; }
const onWin = () => process.platform === 'win32' && !process.env.NEXUS_SAY_BIN;
// Windows: a PowerShell that reads the text from stdin. rate is the Mac's words-per-minute (175 ≈ normal) → -10…10.
function winSay({ voice = '', rate = 0, out = '' } = {}) {
  const q = v => "'" + String(v).replace(/'/g, "''") + "'";   // a PowerShell literal string
  const r = rate ? Math.max(-10, Math.min(10, Math.round((rate - 175) / 22))) : 0;
  const script = `[Console]::InputEncoding=[Text.Encoding]::UTF8; Add-Type -AssemblyName System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer
${voice ? `try { $s.SelectVoice(${q(voice)}) } catch {}` : ''}
$s.Rate = ${r}; ${out ? `$s.SetOutputToWaveFile(${q(out)})` : '$s.SetOutputToDefaultAudioDevice()'}
$t = [Console]::In.ReadToEnd(); if ($t) { $s.Speak($t) }; $s.Dispose()`;
  return ['powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')]];
}

function speakSystem(text, { voice = '', rate = 0 } = {}) {
  stopSpeaking();
  return new Promise(resolve => {
    const args = [];
    if (voice) args.push('-v', voice);
    if (rate) args.push('-r', String(rate));
    args.push('--', text);
    const [cmd, cargs] = onWin() ? winSay({ voice, rate }) : [sayCommand(), args];
    const p = spawn(cmd, cargs, { stdio: [onWin() ? 'pipe' : 'ignore', 'ignore', 'ignore'], windowsHide: true });
    if (onWin()) { p.stdin.on('error', () => {}); p.stdin.end(text); }
    sayProc = p;
    p.on('error', () => { if (sayProc === p) sayProc = null; resolve({ ok: false, error: onWin() ? 'Windows speech is unavailable.' : 'macOS speech (say) is unavailable.' }); });
    p.on('exit', (code, signal) => {
      if (sayProc === p) sayProc = null;
      resolve({ ok: true, interrupted: !!signal });
    });
  });
}
// Render speech to an AAC (.m4a) file instead of the speakers — for N28C, so your phone hears your Mac's voice.
function renderSystem(text, { voice = '', rate = 0, tmpDir = require('os').tmpdir(), lossless = false } = {}) {
  if (onWin()) return new Promise((resolve, reject) => {   // Windows: a WAV file
    const out = require('path').join(tmpDir, `nexus-tts-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.wav`);
    const [cmd, cargs] = winSay({ voice, rate, out });
    const p = spawn(cmd, cargs, { stdio: ['pipe', 'ignore', 'ignore'], windowsHide: true });
    p.stdin.on('error', () => {}); p.stdin.end(text);
    const t = setTimeout(() => { try { p.kill(); } catch {} }, 120000);
    p.on('error', () => { clearTimeout(t); reject(new Error('Windows speech could not render audio.')); });
    p.on('exit', () => { clearTimeout(t); try { const audio = fs.readFileSync(out); fs.unlinkSync(out); resolve({ audio, mime: 'audio/wav' }); } catch { reject(new Error('Windows speech could not render audio.')); } });
  });
  return new Promise((resolve, reject) => {
    // 4.0: for this Mac, render lossless 24 kHz 16-bit audio (the low-bitrate AAC sounded choppy); the phone still gets
    // AAC (smaller), at a higher bit rate than before
    const out = require('path').join(tmpDir, `nexus-tts-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.${lossless ? 'wav' : 'm4a'}`);
    const args = lossless ? ['-o', out, '--file-format=WAVE', '--data-format=LEI16@24000'] : ['-o', out, '--file-format=m4af', '--data-format=aac', '--bit-rate=96000'];
    if (voice) args.push('-v', voice);
    if (rate) args.push('-r', String(rate));
    args.push('--', text);
    execFile(sayCommand(), args, { timeout: 120000 }, err => {
      if (err) return reject(new Error('macOS speech (say) could not render audio.'));
      try { const audio = fs.readFileSync(out); fs.unlinkSync(out); resolve({ audio, mime: lossless ? 'audio/wav' : 'audio/mp4' }); } catch (e) { reject(e); }
    });
  });
}
function stopSpeaking() {
  if (sayProc) { try { if (sayPaused && process.platform !== 'win32') sayProc.kill('SIGCONT'); sayProc.kill('SIGTERM'); } catch {} sayProc = null; }
  sayPaused = false;
}
// 4.8.3: pause / resume the Mac's own voice (the `say` process is stopped and continued). Windows' system voice is rendered
// to audio first instead (see voicecap.js), so it pauses in the window.
let sayPaused = false;
function pauseSpeaking() { if (!sayProc || sayPaused || process.platform === 'win32') return false; try { sayProc.kill('SIGSTOP'); sayPaused = true; } catch {} return sayPaused; }
function resumeSpeaking() { if (!sayProc || !sayPaused) return false; try { sayProc.kill('SIGCONT'); } catch {} sayPaused = false; return true; }
function listSystemVoices() {
  if (onWin()) return new Promise(resolve => {
    const script = `[Console]::OutputEncoding=[Text.Encoding]::UTF8; Add-Type -AssemblyName System.Speech; (New-Object System.Speech.Synthesis.SpeechSynthesizer).GetInstalledVoices() | Where-Object { $_.Enabled } | ForEach-Object { $_.VoiceInfo.Name + "\t" + $_.VoiceInfo.Culture.Name }`;
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')], { timeout: 10000, windowsHide: true }, (err, stdout) => {
      if (err) return resolve([]);
      resolve(String(stdout).split(/\r?\n/).map(l => l.split('\t')).filter(x => x[0] && x[1]).map(([name, lang]) => ({ name: name.trim(), lang: lang.trim().replace('-', '_') })));
    });
  });
  return new Promise(resolve => {
    execFile(sayCommand(), ['-v', '?'], { timeout: 5000 }, (err, stdout) => {
      if (err) return resolve([]);
      const voices = [];
      for (const line of stdout.split('\n')) {
        const m = line.match(/^(.+?)\s+([a-z]{2,3}[_-][A-Za-z0-9_-]+)\s+#/);
        if (m) voices.push({ name: m[1].trim(), lang: m[2] });
      }
      resolve(voices);
    });
  });
}

// ---------------- Cloud speech
const ELEVEN = 'https://api.elevenlabs.io/v1';
const OPENAI = 'https://api.openai.com/v1';

async function bad(res, label) {
  if (res.ok) return;
  let msg = '';
  try { const t = await res.text(); try { const j = JSON.parse(t); msg = j.detail?.message || j.detail || j.error?.message || t; } catch { msg = t; } } catch {}
  if (typeof msg !== 'string') msg = JSON.stringify(msg);
  throw new Error(`${label} ${res.status}: ${msg.slice(0, 200)}`);
}

async function ttsElevenLabs({ key, voice, text, prev = '', next = '', base = ELEVEN }) {
  if (!key) throw new Error('No ElevenLabs key set (Settings → Voice).');
  const res = await fetch(`${base}/text-to-speech/${encodeURIComponent(voice)}?output_format=mp3_44100_128`, {
    method: 'POST',
    headers: { 'xi-api-key': key, 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
    body: JSON.stringify({ text, model_id: 'eleven_turbo_v2_5', ...(prev ? { previous_text: prev.slice(-500) } : {}), ...(next ? { next_text: next.slice(0, 500) } : {}) })   // 4.4.4: the pieces join smoothly
  });
  await bad(res, 'ElevenLabs');
  return { audio: Buffer.from(await res.arrayBuffer()), mime: 'audio/mpeg' };
}
async function ttsOpenAI({ key, voice, text, base = OPENAI }) {
  if (!key) throw new Error('No OpenAI key set (Settings → Providers).');
  const res = await fetch(`${base}/audio/speech`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: 'gpt-4o-mini-tts', voice, input: text, response_format: 'mp3', instructions: 'Speak naturally and warmly, at a relaxed conversational pace, with natural pauses at commas and full stops.' })
  });
  await bad(res, 'OpenAI TTS');
  return { audio: Buffer.from(await res.arrayBuffer()), mime: 'audio/mpeg' };
}

function audioForm(field, audio, mime, extra) {
  const form = new FormData();
  const ext = /mp4|m4a/.test(mime) ? 'm4a' : /ogg/.test(mime) ? 'ogg' : 'webm';
  form.append(field, new Blob([audio], { type: mime }), `speech.${ext}`);
  for (const [k, v] of Object.entries(extra)) form.append(k, v);
  return form;
}
async function sttOpenAI({ key, audio, mime, base = OPENAI }) {
  if (!key) throw new Error('No OpenAI key set (Settings → Providers).');
  const res = await fetch(`${base}/audio/transcriptions`, {
    method: 'POST', headers: { Authorization: `Bearer ${key}` },
    body: audioForm('file', audio, mime, { model: 'gpt-4o-mini-transcribe' })
  });
  await bad(res, 'OpenAI transcription');
  return (await res.json()).text || '';
}
// 3.8: Groq runs Whisper large-v3 turbo (free tier; OpenAI-compatible API) — far better than Windows' built-in recognizer
async function sttGroq({ key, audio, mime, base = 'https://api.groq.com/openai/v1' }) {
  if (!key) throw new Error('No Groq key set (Settings → Models & keys → Groq). Get a free one at console.groq.com/keys.');
  const res = await fetch(`${base}/audio/transcriptions`, { method: 'POST', headers: { Authorization: `Bearer ${key}` }, body: audioForm('file', audio, mime, { model: 'whisper-large-v3-turbo', response_format: 'json' }) });
  await bad(res, 'Groq transcription');
  return (await res.json()).text || '';
}
async function sttElevenLabs({ key, audio, mime, base = ELEVEN }) {
  if (!key) throw new Error('No ElevenLabs key set (Settings → Voice).');
  const res = await fetch(`${base}/speech-to-text`, {
    method: 'POST', headers: { 'xi-api-key': key },
    body: audioForm('file', audio, mime, { model_id: 'scribe_v1' })
  });
  await bad(res, 'ElevenLabs transcription');
  return (await res.json()).text || '';
}

const ELEVEN_VOICES = [
  { id: 'JBFqnCBsd6RMkjVDRZzb', name: 'George' },
  { id: 'Xb7hH8MSUJpSbSDYk0k2', name: 'Alice' }
];
const OPENAI_VOICES = ['alloy', 'ash', 'ballad', 'coral', 'echo', 'fable', 'nova', 'onyx', 'sage', 'shimmer', 'verse'];

module.exports = {
  sttGroq, Helper, fmPrompt, speakable, speechChunks,
  speakSystem, renderSystem, stopSpeaking, pauseSpeaking, resumeSpeaking, listSystemVoices,
  ttsElevenLabs, ttsOpenAI, sttOpenAI, sttElevenLabs,
  ELEVEN_VOICES, OPENAI_VOICES
};
