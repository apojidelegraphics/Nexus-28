// Apoji Admin → Knowledge. Who's on the team comes from Supabase (public.admin_roles, the same list Admin uses):
// Admin calls `claim` with the person's Supabase token; Convex asks Supabase is_admin() with that token and remembers
// the answer for 12 hours. Admin never sees anyone's personal items, only the Teach Nexus queue and lessons.
import { query, mutation, action, internalMutation } from "./_generated/server";
import { internal } from "./_generated/api";
import { v, ConvexError } from "convex/values";
import { paginationOptsValidator } from "convex/server";
import { scope } from "./schema";
import { me, requireAdmin, isAdmin, clip, cleanTags } from "./lib";

declare const process: { env: Record<string, string | undefined> };
const SUPABASE = "https://yzbnxpkuhlxsuwzbjifx.supabase.co";
const PUBLISHABLE = "sb_publishable_LY-EZORCvEQqW6AeQC5a8w_Z7wmeyjn";   // the public key the apps already ship
const HOURS12 = 12 * 3600_000;

export const claim = action({
  args: { token: v.string() },
  handler: async (ctx, { token }): Promise<boolean> => {
    const id = await ctx.auth.getUserIdentity(); if (!id) throw new ConvexError("Sign in first.");
    let sub = ""; try { sub = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).sub; } catch { /* bad token */ }
    if (sub !== id.subject) throw new ConvexError("That token isn't yours.");
    const r = await fetch(`${process.env.SUPABASE_URL || SUPABASE}/rest/v1/rpc/is_admin`, { method: "POST",
      headers: { apikey: process.env.SUPABASE_PUBLISHABLE_KEY || PUBLISHABLE, Authorization: "Bearer " + token, "Content-Type": "application/json" }, body: "{}" });
    const ok = r.ok && (await r.json()) === true;
    await ctx.runMutation(internal.admin.setAdmin, { userId: id.subject, ok });
    return ok;
  },
});
export const setAdmin = internalMutation({
  args: { userId: v.string(), ok: v.boolean() },
  handler: async (ctx, { userId, ok }) => {
    const row = await ctx.db.query("admins").withIndex("by_user", q => q.eq("userId", userId)).unique();
    if (!ok) { if (row) await ctx.db.delete(row._id); return; }
    if (row) await ctx.db.patch(row._id, { until: Date.now() + HOURS12 }); else await ctx.db.insert("admins", { userId, until: Date.now() + HOURS12 });
  },
});
export const amAdmin = query({ args: {}, handler: async (ctx) => { try { return await isAdmin(ctx, await me(ctx)); } catch { return false; } } });

// ---------- the review queue
export const queue = query({
  args: { status: v.union(v.literal("pending"), v.literal("approved"), v.literal("rejected"), v.literal("merged")), paginationOpts: paginationOptsValidator },
  handler: async (ctx, { status, paginationOpts }) => { await requireAdmin(ctx); return await ctx.db.query("teach").withIndex("by_status", q => q.eq("status", status)).order("desc").paginate(paginationOpts); },
});
export const review = mutation({
  args: { id: v.id("teach"), action: v.union(v.literal("approve"), v.literal("reject"), v.literal("merge")),
    title: v.optional(v.string()), text: v.optional(v.string()), scope: v.optional(scope), tags: v.optional(v.array(v.string())), reason: v.optional(v.string()), lessonId: v.optional(v.id("lessons")) },
  handler: async (ctx, a) => {
    const uid = await requireAdmin(ctx);
    const t = await ctx.db.get(a.id); if (!t) throw new ConvexError("Not found.");
    if (t.status !== "pending") throw new ConvexError("Already reviewed.");
    const done = { reviewedBy: uid, reviewedAt: Date.now() };
    if (a.action === "reject") return void await ctx.db.patch(a.id, { status: "rejected", reason: a.reason ? clip(a.reason, 300) : undefined, ...done });
    if (a.action === "merge") {
      if (!a.lessonId) throw new ConvexError("Pick the lesson to merge into.");
      const l = await ctx.db.get(a.lessonId); if (!l) throw new ConvexError("That lesson is gone.");
      if (a.text) await ctx.db.patch(a.lessonId, { text: clip(a.text, 6000), updatedAt: Date.now() });
      return void await ctx.db.patch(a.id, { status: "merged", lessonId: a.lessonId, ...done });
    }
    const body = clip(a.text || (t.kind === "correction" && t.right ? t.right : t.text), 6000);
    const now = Date.now();
    const lessonId = await ctx.db.insert("lessons", { title: clip(a.title || body.split("\n")[0], 140), text: body, scope: a.scope || (["flash", "lyte", "neodela"].includes(t.agent || "") ? t.agent as any : "all"),
      tags: cleanTags(a.tags), source: "teach", active: true, uses: 0, createdBy: uid, createdAt: now, updatedAt: now });
    await ctx.db.patch(a.id, { status: "approved", lessonId, ...done });
    return lessonId;
  },
});

// ---------- lessons
export const lessons = query({
  args: { active: v.boolean(), paginationOpts: paginationOptsValidator },
  handler: async (ctx, { active, paginationOpts }) => { await requireAdmin(ctx); return await ctx.db.query("lessons").withIndex("by_active", q => q.eq("active", active)).order("desc").paginate(paginationOpts); },
});
export const saveLesson = mutation({
  args: { id: v.optional(v.id("lessons")), title: v.string(), text: v.string(), scope, tags: v.optional(v.array(v.string())), active: v.optional(v.boolean()) },
  handler: async (ctx, a) => {
    const uid = await requireAdmin(ctx); const now = Date.now();
    const f = { title: clip(a.title, 140), text: clip(a.text, 6000), scope: a.scope, tags: cleanTags(a.tags), updatedAt: now };
    if (f.text.length < 5) throw new ConvexError("The lesson is empty.");
    if (a.id) { await ctx.db.patch(a.id, { ...f, ...(a.active !== undefined ? { active: a.active } : {}) }); return a.id; }
    return await ctx.db.insert("lessons", { ...f, source: "admin", active: a.active ?? true, uses: 0, createdBy: uid, createdAt: now });
  },
});
// Nexus's own docs (the guide and the wiki): replaces the previous import each release
export const importDocs = mutation({
  args: { docs: v.array(v.object({ title: v.string(), text: v.string(), tags: v.optional(v.array(v.string())) })) },
  handler: async (ctx, { docs }) => {
    const uid = await requireAdmin(ctx);
    for (const old of await ctx.db.query("lessons").withIndex("by_source", q => q.eq("source", "docs")).collect()) await ctx.db.delete(old._id);
    const now = Date.now();
    for (const d of docs.slice(0, 400)) await ctx.db.insert("lessons", { title: clip(d.title, 140), text: clip(d.text, 6000), scope: "all", tags: cleanTags([...(d.tags || []), "nexus-docs"]), source: "docs", active: true, uses: 0, createdBy: uid, createdAt: now, updatedAt: now });
    return { imported: Math.min(docs.length, 400) };
  },
});

// ---------- totals (counts only; no one's content)
export const stats = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const items = await ctx.db.query("items").collect();
    const people = new Set(items.map(i => i.userId)).size;
    const pending = (await ctx.db.query("teach").withIndex("by_status", q => q.eq("status", "pending")).collect()).length;
    const lessons = await ctx.db.query("lessons").withIndex("by_active", q => q.eq("active", true)).collect();
    return { people, items: items.length, files: items.filter(i => i.kind === "file").length, bytes: items.reduce((n, i) => n + (i.size || 0), 0), pending, lessons: lessons.length, lessonUses: lessons.reduce((n, l) => n + l.uses, 0) };
  },
});
