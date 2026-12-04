// Nexus Knowledge Base (4.8.5) schema.
//   items   – your info: about me, facts, notes, files, links (only you can read them)
//   teach   – the Teach Nexus queue: facts, corrections, 👎 feedback and items you chose to share (Admin reviews)
//   lessons – approved lessons every agent uses (plus Nexus's own docs)
//   admins  – who can review, confirmed against Supabase's admin_roles (see admin.ts → claim)
import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const kind = v.union(v.literal("about"), v.literal("fact"), v.literal("note"), v.literal("file"), v.literal("link"));
export const scope = v.union(v.literal("all"), v.literal("flash"), v.literal("lyte"), v.literal("neodela"));

export default defineSchema({
  items: defineTable({
    userId: v.string(),
    kind,
    title: v.string(),
    text: v.string(),
    space: v.optional(v.string()),           // only that Space's chats use it; none = every chat
    tags: v.array(v.string()),
    source: v.string(),                      // mac, windows, n28c, testrun, memory, chat…
    useInChats: v.boolean(),
    shareForTraining: v.boolean(),           // off unless you turn it on for this item
    url: v.optional(v.string()),
    fileId: v.optional(v.id("_storage")),
    fileName: v.optional(v.string()),
    mime: v.optional(v.string()),
    size: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_user", ["userId", "updatedAt"])
    .index("by_user_kind", ["userId", "kind"])
    .searchIndex("search_text", { searchField: "text", filterFields: ["userId", "useInChats"] })
    .searchIndex("search_title", { searchField: "title", filterFields: ["userId", "useInChats"] }),

  teach: defineTable({
    userId: v.string(),
    kind: v.union(v.literal("fact"), v.literal("correction"), v.literal("feedback"), v.literal("shared_item")),
    text: v.string(),                        // scrubbed before it's saved
    wrong: v.optional(v.string()),
    right: v.optional(v.string()),
    sourceUrl: v.optional(v.string()),
    agent: v.optional(v.string()),
    itemId: v.optional(v.id("items")),
    status: v.union(v.literal("pending"), v.literal("approved"), v.literal("rejected"), v.literal("merged")),
    reason: v.optional(v.string()),
    lessonId: v.optional(v.id("lessons")),
    reviewedBy: v.optional(v.string()),
    reviewedAt: v.optional(v.number()),
    createdAt: v.number(),
  })
    .index("by_status", ["status", "createdAt"])
    .index("by_user", ["userId", "createdAt"]),

  lessons: defineTable({
    title: v.string(),
    text: v.string(),
    scope,
    tags: v.array(v.string()),
    source: v.union(v.literal("teach"), v.literal("docs"), v.literal("admin")),
    active: v.boolean(),
    uses: v.number(),
    createdBy: v.string(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_source", ["source"])
    .index("by_active", ["active", "updatedAt"])
    .searchIndex("search_text", { searchField: "text", filterFields: ["active", "scope"] }),

  admins: defineTable({ userId: v.string(), until: v.number() }).index("by_user", ["userId"]),
});
