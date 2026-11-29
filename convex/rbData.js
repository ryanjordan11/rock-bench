import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { requireUserId } from "./rbAuth.js";

const runFields = {
  prompt: v.optional(v.string()),
  model: v.optional(v.string()),
  verdict: v.string(),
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
};

/* ---------- record a run (auto: no way to skip) ---------- */

export const recordRun = mutation({
  args: { token: v.string(), createdAt: v.optional(v.number()), ...runFields },
  handler: async (ctx, { token, createdAt, ...fields }) => {
    const userId = await requireUserId(ctx, token);
    const runId = await ctx.db.insert("runs", {
      userId,
      ...fields,
      disputed: false,
      createdAt: createdAt || Date.now(),
    });
    const batch = await ctx.db
      .query("batches")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .unique();
    if (batch && !batch.complete) {
      const done = batch.done + 1;
      const isPass = fields.verdict === "pass";
      await ctx.db.patch(batch._id, {
        done,
        pass: batch.pass + (isPass ? 1 : 0),
        fail: batch.fail + (isPass ? 0 : 1),
        totalChars: batch.totalChars + fields.expectedLen,
        totalBytes:
          batch.totalBytes +
          (fields.expectedBytes || 0),
        runIds: [...batch.runIds, runId],
        complete: done >= batch.target,
      });
    }
    return runId;
  },
});

/* ---------- my runs ---------- */

export const getMyRuns = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const userId = await requireUserId(ctx, token);
    return await ctx.db
      .query("runs")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .order("desc")
      .take(200);
  },
});

/* ---------- disputes (own runs only) ---------- */

export const disputeRun = mutation({
  args: { token: v.string(), runId: v.id("runs"), reason: v.string() },
  handler: async (ctx, { token, runId, reason }) => {
    const userId = await requireUserId(ctx, token);
    const run = await ctx.db.get(runId);
    if (!run || run.userId !== userId) throw new Error("Run not found.");
    await ctx.db.patch(runId, {
      disputed: true,
      disputeReason: reason,
      disputedAt: Date.now(),
    });
    return "ok";
  },
});

/* ---------- batches (server-side truth) ---------- */

export const getMyBatch = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const userId = await requireUserId(ctx, token);
    return await ctx.db
      .query("batches")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .unique();
  },
});

export const startBatch = mutation({
  args: { token: v.string(), target: v.number() },
  handler: async (ctx, { token, target }) => {
    const userId = await requireUserId(ctx, token);
    if (!target || target < 1) throw new Error("Enter how many runs you plan to do.");
    const now = Date.now();
    const existing = await ctx.db
      .query("batches")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .unique();
    const fresh = {
      target,
      done: 0,
      pass: 0,
      fail: 0,
      totalChars: 0,
      totalBytes: 0,
      runIds: [],
      startedAt: now,
      complete: false,
    };
    if (existing) await ctx.db.patch(existing._id, fresh);
    else await ctx.db.insert("batches", { userId, ...fresh });
    return "ok";
  },
});

export const clearBatch = mutation({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const userId = await requireUserId(ctx, token);
    const existing = await ctx.db
      .query("batches")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .unique();
    if (existing) await ctx.db.delete(existing._id);
    return "ok";
  },
});

/* ---------- one-time import of local browser runs ---------- */

export const importLocalRuns = mutation({
  args: { token: v.string(), runs: v.array(v.any()) },
  handler: async (ctx, { token, runs }) => {
    const userId = await requireUserId(ctx, token);
    let imported = 0;
    for (const r of runs) {
      if (!r || !r.expectedHash || !r.actualHash || !r.verdict) continue;
      await ctx.db.insert("runs", {
        userId,
        prompt: r.prompt || undefined,
        model: r.model || undefined,
        verdict: r.verdict,
        expectedLen: r.expectedLen || 0,
        actualLen: r.actualLen || 0,
        expectedBytes: r.expectedBytes || undefined,
        actualBytes: r.actualBytes || undefined,
        totalDiffs: r.totalDiffs || 0,
        firstDiff: r.firstDiff == null ? undefined : r.firstDiff,
        expectedHash: r.expectedHash,
        actualHash: r.actualHash,
        snippet: r.snippet || undefined,
        screenshots: r.screenshots || undefined,
        youtube: r.youtube || undefined,
        disputed: !!r.disputed,
        disputeReason: r.disputeReason || undefined,
        disputedAt: r.disputedAt ? Date.parse(r.disputedAt) : undefined,
        createdAt: r.createdAtISO ? Date.parse(r.createdAtISO) : Date.now(),
      });
      imported += 1;
    }
    return imported;
  },
});

/* ---------- leaderboard (real runs, newest first) ---------- */

export const leaderboard = query({
  args: {},
  handler: async (ctx) => {
    const runs = await ctx.db
      .query("runs")
      .withIndex("by_creation")
      .order("desc")
      .take(100);
    const out = [];
    for (const r of runs) {
      const u = await ctx.db.get(r.userId);
      out.push({
        _id: r._id,
        runner: u ? u.name : "Unknown",
        model: r.model || "Unnamed model",
        prompt: r.prompt,
        verdict: r.verdict,
        expectedLen: r.expectedLen,
        actualLen: r.actualLen,
        expectedBytes: r.expectedBytes,
        actualBytes: r.actualBytes,
        totalDiffs: r.totalDiffs,
        firstDiff: r.firstDiff,
        expectedHash: r.expectedHash,
        actualHash: r.actualHash,
        disputed: r.disputed,
        youtube: r.youtube,
        createdAt: r.createdAt,
      });
    }
    return out;
  },
});

/* ---------- public blog (published posts) ---------- */

export const listPublished = query({
  args: {},
  handler: async (ctx) => {
    const posts = await ctx.db.query("blogs").collect();
    return posts
      .filter((p) => p.status === "published")
      .sort((a, b) => (b.publishedAt || b.updatedAt) - (a.publishedAt || a.updatedAt))
      .slice(0, 100);
  },
});

export const getPostBySlug = query({
  args: { slug: v.string() },
  handler: async (ctx, { slug }) => {
    const post = await ctx.db
      .query("blogs")
      .withIndex("by_slug", (q) => q.eq("slug", slug))
      .unique();
    if (!post || post.status !== "published") return null;
    return post;
  },
});
