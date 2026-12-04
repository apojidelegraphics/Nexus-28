// Approved lessons: what every agent checks before answering (signed in or not; nothing personal is in here).
import { query, mutation } from "./_generated/server";
import { v } from "convex/values";
import { clip } from "./lib";

export const search = query({
  args: { q: v.string(), agent: v.optional(v.string()), limit: v.optional(v.number()) },
  handler: async (ctx, { q, agent, limit }) => {
    const term = clip(q, 300); if (!term) return [];
    const n = Math.min(limit || 3, 8), ag = String(agent || "").toLowerCase();
    const scopes = ["all", ...(["flash", "lyte", "neodela"].includes(ag) ? [ag] : [])] as ("all" | "flash" | "lyte" | "neodela")[];
    const out: any[] = [];
    for (const s of scopes) out.push(...await ctx.db.query("lessons").withSearchIndex("search_text", x => x.search("text", term).eq("active", true).eq("scope", s)).take(n));
    return out.slice(0, n).map(l => ({ id: l._id, title: l.title, text: l.text.slice(0, 1200), source: l.source }));
  },
});

// the apps say which lessons they used, so Admin can see what's useful
export const used = mutation({
  args: { ids: v.array(v.id("lessons")) },
  handler: async (ctx, { ids }) => { for (const id of ids.slice(0, 8)) { const l = await ctx.db.get(id); if (l?.active) await ctx.db.patch(id, { uses: l.uses + 1 }); } },
});
