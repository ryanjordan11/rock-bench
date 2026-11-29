import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  users: defineTable({
    email: v.string(),
    passwordHash: v.string(),
    passwordSalt: v.string(),
    name: v.string(),
    createdAt: v.number(),
    isAdmin: v.optional(v.boolean()),
  }).index("by_email", ["email"]),

  sessions: defineTable({
    token: v.string(),
    userId: v.id("users"),
    createdAt: v.number(),
    expiresAt: v.number(),
  })
    .index("by_token", ["token"])
    .index("by_user", ["userId"]),

  runs: defineTable({
    userId: v.id("users"),
    prompt: v.optional(v.string()),
    model: v.optional(v.string()),
    verdict: v.string(), // "pass" | "fail"
    expectedLen: v.number(),
    actualLen: v.number(),
    expectedBytes: v.optional(v.number()),
    actualBytes: v.optional(v.number()),
    totalDiffs: v.number(),
    firstDiff: v.optional(v.number()),
    expectedHash: v.string(),
    actualHash: v.string(),
    snippet: v.optional(v.string()),
    screenshots: v.optional(
      v.array(v.object({ name: v.string(), size: v.number() }))
    ),
    youtube: v.optional(v.string()),
    disputed: v.boolean(),
    disputeReason: v.optional(v.string()),
    disputedAt: v.optional(v.number()),
    createdAt: v.number(),
  })
    .index("by_user", ["userId"])
    .index("by_creation", ["createdAt"]),

  batches: defineTable({
    userId: v.id("users"),
    target: v.number(),
    done: v.number(),
    pass: v.number(),
    fail: v.number(),
    totalChars: v.number(),
    totalBytes: v.number(),
    runIds: v.array(v.id("runs")),
    startedAt: v.number(),
    complete: v.boolean(),
  }).index("by_user", ["userId"]),

  blogs: defineTable({
    authorId: v.id("users"),
    title: v.string(),
    slug: v.string(),
    excerpt: v.optional(v.string()),
    bodyHtml: v.string(),
    category: v.optional(v.string()),
    status: v.string(),
    publishedAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index("by_slug", ["slug"]).index("by_status", ["status"]),
});
