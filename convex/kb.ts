// Your knowledge base: about me, facts, notes, files and links. Every function checks the sign-in and only ever
// touches the signed-in person's own items (Admin can't read them either).
import { query, mutation } from "./_generated/server";
import { v, ConvexError } from "convex/values";
import { kind } from "./schema";
import { me, LIMITS, clip, cleanTags, scrub } from "./lib";
import { Id } from "./_generated/dataModel";

async function mine(ctx: any, id: Id<"items">) {
  const uid = await me(ctx);
  const it = await ctx.db.get(id);
  if (!it || it.userId !== uid) throw new ConvexError("That item isn't in your knowledge base.");
  return { uid, it };
}
async function counts(ctx: any, uid: string) {
  const all = await ctx.db.query("items").withIndex("by_user", (q: any) => q.eq("userId", uid)).collect();
  return { items: all.length, files: all.filter((x: any) => x.kind === "file").length, links: all.filter((x: any) => x.kind === "link").length, bytes: all.reduce((n: number, x: any) => n + (x.size || 0), 0) };
}

export const status = query({
  args: {},
  handler: async (ctx) => { const uid = await me(ctx); return { ...(await counts(ctx, uid)), limits: LIMITS }; },
});

export const list = query({
  args: { kind: v.optional(kind), space: v.optional(v.string()), limit: v.optional(v.number()) },
  handler: async (ctx, a) => {
    const uid = await me(ctx);
    let rows = await ctx.db.query("items").withIndex("by_user", q => q.eq("userId", uid)).order("desc").take(LIMITS.items);
    if (a.kind) rows = rows.filter(r => r.kind === a.kind);
    if (a.space !== undefined) rows = rows.filter(r => (r.space || "") === a.space);
    return rows.slice(0, Math.min(a.limit || LIMITS.items, LIMITS.items)).map(r => ({ ...r, text: r.text.slice(0, 400), long: r.text.length > 400 }));
  },
});

export const get = query({
  args: { id: v.id("items") },
  handler: async (ctx, { id }) => { const { it } = await mine(ctx, id); return { ...it, fileUrl: it.fileId ? await ctx.storage.getUrl(it.fileId) : null }; },
});

// What agents read before answering: the best matches for a message, from this chat's Space (or everywhere).
// About-me items are always included (they're short and always relevant).
export const search = query({
  args: { q: v.string(), space: v.optional(v.string()), limit: v.optional(v.number()) },
  handler: async (ctx, { q, space, limit }) => {
    const uid = await me(ctx);
    const n = Math.min(limit || 5, 10), term = clip(q, 300);
    const okSpace = (r: any) => !r.space || r.space === space;
    const about = (await ctx.db.query("items").withIndex("by_user_kind", x => x.eq("userId", uid).eq("kind", "about")).collect()).filter(r => r.useInChats);
    if (!term) return { about: about.map(snip(term)), hits: [] };
    const [byText, byTitle] = await Promise.all([
      ctx.db.query("items").withSearchIndex("search_text", s => s.search("text", term).eq("userId", uid).eq("useInChats", true)).take(20),
      ctx.db.query("items").withSearchIndex("search_title", s => s.search("title", term).eq("userId", uid).eq("useInChats", true)).take(10),
    ]);
    const seen = new Set<string>(), hits: any[] = [];
    for (const r of [...byTitle, ...byText]) { if (r.kind === "about" || seen.has(r._id) || !okSpace(r)) continue; seen.add(r._id); hits.push(r); if (hits.length >= n) break; }
    return { about: about.map(snip(term)), hits: hits.map(snip(term)) };
  },
});
// a ~700-character window around the first matching word, so long files don't flood the prompt
const snip = (term: string) => (r: any) => {
  const words = term.toLowerCase().split(/\W+/).filter(w => w.length > 2);
  const low = r.text.toLowerCase(); let at = -1;
  for (const w of words) { const i = low.indexOf(w); if (i >= 0 && (at < 0 || i < at)) at = i; }
  const start = Math.max(0, at - 200), text = r.text.slice(start, start + 700);
  return { id: r._id, kind: r.kind, title: r.title, url: r.url || null, space: r.space || null, text: (start ? "…" : "") + text + (r.text.length > start + 700 ? "…" : "") };
};

export const add = mutation({
  args: { kind, title: v.optional(v.string()), text: v.string(), space: v.optional(v.string()), tags: v.optional(v.array(v.string())), url: v.optional(v.string()), source: v.optional(v.string()) },
  handler: async (ctx, a) => {
    const uid = await me(ctx);
    if (a.kind === "file") throw new ConvexError("Add files with addFile.");
    const text = clip(a.text, LIMITS.text); if (text.length < 2) throw new ConvexError("That's empty.");
    const c = await counts(ctx, uid);
    if (c.items >= LIMITS.items) throw new ConvexError(`Your knowledge base is full (${LIMITS.items} items). Delete some first.`);
    if (a.kind === "link" && c.links >= LIMITS.links) throw new ConvexError(`You can save up to ${LIMITS.links} links.`);
    if (a.kind === "link" && !/^https?:\/\//i.test(a.url || "")) throw new ConvexError("A link needs a web address.");
    if (a.kind === "fact") {   // the same fact twice (same Space) is skipped
      const dup = (await ctx.db.query("items").withIndex("by_user_kind", q => q.eq("userId", uid).eq("kind", "fact")).collect()).find(x => x.text.toLowerCase() === text.toLowerCase() && (x.space || "") === (a.space || ""));
      if (dup) return dup._id;
    }
    const now = Date.now();
    return await ctx.db.insert("items", { userId: uid, kind: a.kind, title: clip(a.title || text.split("\n")[0], LIMITS.title), text, space: a.space ? clip(a.space, 80) : undefined,
      tags: cleanTags(a.tags), source: clip(a.source || "app", 20), useInChats: true, shareForTraining: false, url: a.url ? clip(a.url, 2000) : undefined, createdAt: now, updatedAt: now });
  },
});

export const update = mutation({
  args: { id: v.id("items"), title: v.optional(v.string()), text: v.optional(v.string()), space: v.optional(v.union(v.string(), v.null())), tags: v.optional(v.array(v.string())), useInChats: v.optional(v.boolean()) },
  handler: async (ctx, a) => {
    const { it } = await mine(ctx, a.id);
    const patch: any = { updatedAt: Date.now() };
    if (a.title !== undefined) patch.title = clip(a.title, LIMITS.title) || it.title;
    if (a.text !== undefined) { const t = clip(a.text, it.kind === "file" ? LIMITS.fileText : LIMITS.text); if (t.length < 2) throw new ConvexError("That's empty."); patch.text = t; }
    if (a.space !== undefined) patch.space = a.space ? clip(a.space, 80) : undefined;
    if (a.tags !== undefined) patch.tags = cleanTags(a.tags);
    if (a.useInChats !== undefined) patch.useInChats = a.useInChats;
    await ctx.db.patch(a.id, patch);
  },
});

export const remove = mutation({
  args: { id: v.id("items") },
  handler: async (ctx, { id }) => { const { it } = await mine(ctx, id); if (it.fileId) await ctx.storage.delete(it.fileId); await ctx.db.delete(id); },
});

// ---------- files: the app pulls the text out (PDF, DOCX, TXT, MD), uploads the original, then calls addFile
export const uploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    const uid = await me(ctx); const c = await counts(ctx, uid);
    if (c.files >= LIMITS.files) throw new ConvexError(`You can keep up to ${LIMITS.files} files.`);
    if (c.items >= LIMITS.items) throw new ConvexError(`Your knowledge base is full (${LIMITS.items} items).`);
    return await ctx.storage.generateUploadUrl();
  },
});
export const addFile = mutation({
  args: { storageId: v.id("_storage"), fileName: v.string(), text: v.string(), title: v.optional(v.string()), space: v.optional(v.string()), tags: v.optional(v.array(v.string())), source: v.optional(v.string()) },
  handler: async (ctx, a) => {
    const uid = await me(ctx);
    const meta = await ctx.db.system.get(a.storageId);
    if (!meta) throw new ConvexError("The upload didn't arrive. Try again.");
    const bad = async (m: string) => { await ctx.storage.delete(a.storageId); throw new ConvexError(m); };
    if (meta.size > LIMITS.fileBytes) return bad("Files can be up to 5 MB.");
    const c = await counts(ctx, uid);
    if (c.files >= LIMITS.files) return bad(`You can keep up to ${LIMITS.files} files.`);
    let text = clip(a.text, LIMITS.fileText);
    if (a.text.length > LIMITS.fileText) text += "\n\n[Only the first 200,000 characters were kept.]";
    const now = Date.now();
    return await ctx.db.insert("items", { userId: uid, kind: "file", title: clip(a.title || a.fileName, LIMITS.title), text: text || "(no text found in this file)", space: a.space ? clip(a.space, 80) : undefined,
      tags: cleanTags(a.tags), source: clip(a.source || "app", 20), useInChats: true, shareForTraining: false, fileId: a.storageId, fileName: clip(a.fileName, 200), mime: meta.contentType || undefined, size: meta.size, createdAt: now, updatedAt: now });
  },
});

// ---------- moving Memory over (once, from each app); facts already there are skipped
export const importMemory = mutation({
  args: { items: v.array(v.object({ text: v.string(), space: v.optional(v.string()), at: v.optional(v.number()) })), source: v.string() },
  handler: async (ctx, { items, source }) => {
    const uid = await me(ctx);
    const have = new Set((await ctx.db.query("items").withIndex("by_user_kind", q => q.eq("userId", uid).eq("kind", "fact")).collect()).map(x => x.text.toLowerCase() + "|" + (x.space || "")));
    let added = 0, total = (await counts(ctx, uid)).items;
    for (const m of items.slice(0, 200)) {
      const text = clip(m.text, 400); const key = text.toLowerCase() + "|" + (m.space || "");
      if (text.length < 3 || have.has(key) || total >= LIMITS.items) continue;
      have.add(key); total++; added++;
      const at = m.at || Date.now();
      await ctx.db.insert("items", { userId: uid, kind: "fact", title: clip(text, LIMITS.title), text, space: m.space ? clip(m.space, 80) : undefined, tags: [], source: clip(source, 20), useInChats: true, shareForTraining: false, createdAt: at, updatedAt: at });
    }
    return { added };
  },
});

// ---------- sharing one item for training (it goes to the Teach Nexus queue, scrubbed); turning it off pulls it back
export const setShare = mutation({
  args: { id: v.id("items"), share: v.boolean() },
  handler: async (ctx, { id, share }) => {
    const { uid, it } = await mine(ctx, id);
    await ctx.db.patch(id, { shareForTraining: share, updatedAt: Date.now() });
    const queued = await ctx.db.query("teach").withIndex("by_user", q => q.eq("userId", uid)).filter(q => q.eq(q.field("itemId"), id)).collect();
    if (share && !queued.some(t => t.status === "pending")) await ctx.db.insert("teach", { userId: uid, kind: "shared_item", text: scrub(`${it.title}\n\n${it.text}`).slice(0, 8000), itemId: id, status: "pending", createdAt: Date.now() });
    if (!share) for (const t of queued) if (t.status === "pending") await ctx.db.delete(t._id);
  },
});

// ---------- everything you have, and deleting everything
export const exportAll = query({
  args: {},
  handler: async (ctx) => {
    const uid = await me(ctx);
    const rows = await ctx.db.query("items").withIndex("by_user", q => q.eq("userId", uid)).collect();
    return Promise.all(rows.map(async r => ({ ...r, fileUrl: r.fileId ? await ctx.storage.getUrl(r.fileId) : null })));
  },
});
export const wipe = mutation({
  args: { confirm: v.literal("DELETE EVERYTHING") },
  handler: async (ctx) => {
    const uid = await me(ctx);
    const rows = await ctx.db.query("items").withIndex("by_user", q => q.eq("userId", uid)).collect();
    for (const r of rows) { if (r.fileId) await ctx.storage.delete(r.fileId); await ctx.db.delete(r._id); }
    for (const t of await ctx.db.query("teach").withIndex("by_user", q => q.eq("userId", uid)).collect()) if (t.status === "pending") await ctx.db.delete(t._id);
    return { deleted: rows.length };
  },
});
