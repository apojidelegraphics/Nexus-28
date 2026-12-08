// 4.8.5 Always On: one switch that says yes to every "Allow?" card for you, and then shows exactly what it allowed.
//   • Every action it approves is written down (what, when, which agent, which chat) and shown in the chat and in
//     Settings → Activity → Always On.
//   • If Nexus can undo it (calendar events, reminders, volume, dark mode, clipboard, Obsidian notes), there's an Undo button.
//   • If it can't, it says how you can undo it yourself (an email that went out, an app that opened, a message sent…).
//   • Axiom, Shared Space answers and anything that spends money still ask (see NEVER). It never turns itself on.
'use strict';
const fs = require('fs');

// Always asked, even with Always On: anything that spends money or wipes things out for good
const NEVER = /stripe|payment|charge|refund|invoice|transfer_money|buy|purchase|delete_account|drop_table|wipe|format_disk|rm_rf/i;

// How to undo it yourself when Nexus can't
function howToUndo(tool, args = {}, route = null) {
  const t = String(tool || '');
  if (/imessage_send|send_message|sms/.test(t)) return 'Messages can\'t be unsent by Nexus. In Messages, right-click the message → Undo Send (within 2 minutes), or Delete to remove it on your side.';
  if (/mail_send|gmail_send|send_email|send_mail/.test(t)) return 'An email that went out can\'t be pulled back by Nexus. If your mail app has Undo Send, use it right away; otherwise send a short follow-up.';
  if (/mail_draft|draft/.test(t)) return 'Open Mail → Drafts and delete the draft.';
  if (t === 'open_app') return `Quit ${args.name || 'the app'} (⌘Q on a Mac, Alt+F4 on Windows).`;
  if (t === 'open_url') return 'Close the tab or window that opened.';
  if (t === 'open_file') return 'Close the file (nothing in it was changed).';
  if (t === 'run_shortcut') return `Open the Shortcuts app and look at what "${args.name || 'the Shortcut'}" does; undo those steps there.`;
  if (t === 'media_control' || t === 'media_controls' || /spotify_(play|control|queue)/.test(t)) return 'Press play/pause or skip back in your music app.';
  if (t === 'set_timer') return 'Cancel the timer in ☰ → Timers.';
  if (t === 'change_setting') return `Change it back in Settings${args.key ? ` (${args.key})` : ''}.`;
  if (/smart_home/.test(t)) return 'Switch it back in your smart home app (or ask Nexus to).';
  if (/slack|discord|telegram|post|reply|comment/.test(t)) return 'Delete the post or message in that app (Nexus can\'t take it back).';
  if (/calendar|event/.test(t)) return 'Open Calendar and delete or edit the event.';
  if (/reminder/.test(t)) return 'Open Reminders and delete it.';
  if (/write|create|update|edit|save|append|move|rename/.test(t)) return route?.connector ? `Open ${route.connector} and change it back (Nexus can't undo connector changes).` : 'Open the file or item and change it back (check the details above for what changed).';
  if (/delete|remove|trash/.test(t)) return route?.connector ? `Look in ${route.connector}'s trash or history to restore it.` : 'Look in the Trash (or the app\'s Recently Deleted) to put it back.';
  return 'Nexus can\'t undo this one automatically. The details above say exactly what it did, so you can reverse it in that app.';
}

class AlwaysOn {
  constructor({ file, now = () => Date.now() } = {}) { this.file = file; this.now = now; this.list = null; }
  load() { if (this.list) return this.list; try { this.list = JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch { this.list = []; } if (!Array.isArray(this.list)) this.list = []; return this.list; }
  save() { if (!this.file) return; try { fs.writeFileSync(this.file, JSON.stringify(this.list.slice(0, 300))); } catch {} }
  // Should Always On answer this card? (Axiom's Blueprint and anything that spends money still ask)
  allows({ tool = '', label = '', detail = '' } = {}, { apex = false } = {}) {
    if (apex || tool === 'blueprint') return false;
    return !NEVER.test(`${tool} ${label}`);
  }
  // Write down what it approved (returns the entry; `pending` until the tool finishes)
  record({ callId = '', tool = '', label = '', detail = '', persona = '', convId = '', source = 'chat', route = null, args = {} }) {
    const e = { id: 'ao' + this.now().toString(36) + Math.random().toString(36).slice(2, 5), at: this.now(), callId: String(callId), tool, label: String(label).slice(0, 140), detail: String(detail).slice(0, 240),
      persona, convId, source, status: 'approved', rollbackId: null, undo: null, how: howToUndo(tool, args, route), undone: false };
    this.load().unshift(e); this.save();
    return e;
  }
  // The tool finished: link its Rollback entry (if Nexus can undo it) or its own undo info (Obsidian), and the result
  finish(entry, { ok = true, summary = '', rollbackId = null, undo = null } = {}) {
    const e = this.load().find(x => x.id === entry?.id); if (!e) return null;
    Object.assign(e, { status: ok ? 'done' : 'failed', summary: String(summary || '').slice(0, 200), rollbackId: rollbackId || null, undo: undo || null });
    if (rollbackId || undo) e.how = '';
    this.save(); return e;
  }
  // The newest approved-but-unfinished entry for this tool (the agent loop doesn't hand the call id to exec)
  openFor(tool) { return this.load().find(x => x.tool === tool && x.status === 'approved' && this.now() - x.at < 10 * 60e3) || null; }
  entries({ since = 0, limit = 100 } = {}) { return this.load().filter(e => e.at >= since).slice(0, limit); }
  canUndo(e) { return !!(e && !e.undone && e.status === 'done' && (e.rollbackId || e.undo)); }
  markUndone(id) { const e = this.load().find(x => x.id === id); if (e) { e.undone = true; e.undoneAt = this.now(); this.save(); } return e; }
  clear() { this.list = []; this.save(); }
}

// What the chat shows under an answer: "Always On allowed 2 things" with the list
function summaryLine(entries) {
  const n = entries.length; if (!n) return '';
  return `⚡ Always On allowed ${n} thing${n === 1 ? '' : 's'}: ` + entries.slice(0, 4).map(e => e.label + (e.detail ? ` (${e.detail.slice(0, 60)})` : '')).join(' · ') + (n > 4 ? ` · +${n - 4} more` : '');
}

module.exports = { AlwaysOn, howToUndo, summaryLine, NEVER };
