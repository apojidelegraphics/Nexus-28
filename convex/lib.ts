// Shared helpers: who's asking, limits, and the same scrub the desktop app uses before anything is shared (training.js).
import { ConvexError } from "convex/values";
import { QueryCtx, MutationCtx } from "./_generated/server";

export const LIMITS = { items: 300, files: 25, fileBytes: 5 * 1024 * 1024, fileText: 200_000, links: 50, text: 20_000, title: 140, teachPerDay: 20 };

export async function me(ctx: QueryCtx | MutationCtx) {
  const id = await ctx.auth.getUserIdentity();
  if (!id) throw new ConvexError("Sign in to Nexus to use your knowledge base.");
  if ((id as any).is_anonymous === true) throw new ConvexError("Guests can't use the synced knowledge base. Make a free account.");
  return id.subject;   // the Supabase user ID
}
export async function isAdmin(ctx: QueryCtx | MutationCtx, userId: string) {
  const a = await ctx.db.query("admins").withIndex("by_user", q => q.eq("userId", userId)).unique();
  return !!a && a.until > Date.now();
}
export async function requireAdmin(ctx: QueryCtx | MutationCtx) {
  const uid = await me(ctx);
  if (!(await isAdmin(ctx, uid))) throw new ConvexError("Apoji Team only.");
  return uid;
}

const RULES: [RegExp, string][] = [
  [/\b[\w.+-]+@[\w-]+\.[\w.-]+\b/g, "[email]"],
  [/\b(?:sk|pk|rk)-[A-Za-z0-9_-]{16,}\b/g, "[key]"], [/\bsk-or-v1-[a-f0-9]{20,}\b/gi, "[key]"], [/\bgh[pousr]_[A-Za-z0-9]{20,}\b/g, "[key]"],
  [/\bAKIA[0-9A-Z]{16}\b/g, "[key]"], [/\bAIza[0-9A-Za-z_-]{30,}\b/g, "[key]"], [/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g, "[token]"],
  [/\b(?:\d[ -]?){13,19}\b/g, "[number]"],
  [/(\+?\d{1,3}[ .-]?)?\(?\d{3}\)?[ .-]?\d{3}[ .-]?\d{4}\b/g, "[phone]"],
  [/\b\d{3}-\d{2}-\d{4}\b/g, "[id]"],
  [/(https?:\/\/[^\s?#]+)\?[^\s#)]+/g, "$1"],
  [/\b(password|passcode|pin)\s*(is|:)\s*\S+/gi, "$1 [hidden]"],
];
export function scrub(text: string) { let t = String(text || ""); for (const [re, to] of RULES) t = t.replace(re, to); return t; }
export const clip = (s: unknown, n: number) => String(s ?? "").replace(/\r/g, "").trim().slice(0, n);
export const cleanTags = (t?: string[]) => [...new Set((t || []).map(x => clip(x, 30).toLowerCase()).filter(Boolean))].slice(0, 12);
export const DAY = 86_400_000;
