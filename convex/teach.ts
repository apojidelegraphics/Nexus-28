// Teach Nexus: anyone signed in can send a fact or a correction (and the apps send 👎 / "a better answer" feedback
// here too). Everything is scrubbed first and waits for an Apoji Team review in Admin → Knowledge.
import { query, mutation } from "./_generated/server";
import { v, ConvexError } from "convex/values";
import { me, LIMITS, clip, scrub, DAY } from "./lib";

export const submit = mutation({
  args: { kind: v.union(v.literal("fact"), v.literal("correction"), v.literal("feedback")), text: v.string(),
    wrong: v.optional(v.string()), right: v.optional(v.string()), sourceUrl: v.optional(v.string()), agent: v.optional(v.string()) },
  handler: async (ctx, a) => {
    const uid = await me(ctx);
    const today = (await ctx.db.query("teach").withIndex("by_user", q => q.eq("userId", uid).gt("createdAt", Date.now() - DAY)).collect()).length;
    if (today >= LIMITS.teachPerDay) throw new ConvexError(`That's ${LIMITS.teachPerDay} today. Thanks! Send more tomorrow.`);
    const text = scrub(clip(a.text, 4000)); if (text.length < 5) throw new ConvexError("Say a little more.");
    if (a.sourceUrl && !/^https?:\/\//i.test(a.sourceUrl)) throw new ConvexError("The source needs to be a web address.");
    return await ctx.db.insert("teach", { userId: uid, kind: a.kind, text,
      wrong: a.wrong ? scrub(clip(a.wrong, 4000)) : undefined, right: a.right ? scrub(clip(a.right, 4000)) : undefined,
      sourceUrl: a.sourceUrl ? clip(a.sourceUrl, 2000) : undefined, agent: a.agent ? clip(a.agent, 30).toLowerCase() : undefined, status: "pending", createdAt: Date.now() });
  },
});

// what you've sent and what happened to it
export const mine = query({
  args: {},
  handler: async (ctx) => {
    const uid = await me(ctx);
    return (await ctx.db.query("teach").withIndex("by_user", q => q.eq("userId", uid)).order("desc").take(100))
      .map(t => ({ id: t._id, kind: t.kind, text: t.text.slice(0, 300), status: t.status, reason: t.reason || null, createdAt: t.createdAt }));
  },
});
