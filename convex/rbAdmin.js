import { mutation, query, internalMutation } from "./_generated/server";
import { v } from "convex/values";
import { requireUserId } from "./rbAuth.js";

/* Admin guard: validates session token, loads user, requires isAdmin. */
async function requireAdmin(ctx, token) {
  const userId = await requireUserId(ctx, token);
  const user = await ctx.db.get(userId);
  if (!user || user.isAdmin !== true) throw new Error("Admin access required.");
  return userId;
}

/* ---------- overview stats (admin) ---------- */

export const overview = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    await requireAdmin(ctx, token);
    const users = await ctx.db.query("users").collect();
    const runs = await ctx.db.query("runs").collect();
    const batches = await ctx.db.query("batches").collect();
    const blogs = await ctx.db.query("blogs").collect();
    const published = blogs.filter((b) => b.status === "published");
    const latestRunAt = runs.length ? Math.max(...runs.map((r) => r.createdAt)) : null;
    const totalChars = runs.reduce((acc, r) => acc + (r.expectedLen || 0), 0);
    return {
      users: users.length,
      runs: runs.length,
      batches: batches.length,
      blogs: blogs.length,
      published: published.length,
      latestRunAt,
      totalChars,
    };
  },
});

/* ---------- users (admin) ---------- */

export const listUsers = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    await requireAdmin(ctx, token);
    const users = await ctx.db.query("users").collect();
    return users.map((u) => ({
      _id: u._id,
      email: u.email,
      name: u.name,
      isAdmin: u.isAdmin === true,
      createdAt: u.createdAt,
    }));
  },
});

export const setUserAdmin = mutation({
  args: { token: v.string(), userId: v.id("users"), isAdmin: v.boolean() },
  handler: async (ctx, { token, userId, isAdmin }) => {
    await requireAdmin(ctx, token);
    await ctx.db.patch(userId, { isAdmin });
    return "ok";
  },
});

/* ---------- runs / batches (admin) ---------- */

export const listRuns = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    await requireAdmin(ctx, token);
    const runs = await ctx.db.query("runs").order("desc").take(500);
    return runs;
  },
});

export const listBatches = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    await requireAdmin(ctx, token);
    const batches = await ctx.db.query("batches").collect();
    return batches;
  },
});

/* ---------- dispute resolution (admin) ---------- */

export const resolveDispute = mutation({
  args: { token: v.string(), runId: v.id("runs") },
  handler: async (ctx, { token, runId }) => {
    await requireAdmin(ctx, token);
    const run = await ctx.db.get(runId);
    if (!run) throw new Error("Run not found.");
    const patch = { disputed: false };
    if (run.disputeReason != null) patch.disputeReason = undefined;
    if (run.disputedAt != null) patch.disputedAt = undefined;
    await ctx.db.patch(runId, patch);
    return "ok";
  },
});

/* ---------- run deletion (admin) ---------- */

export const deleteRun = mutation({
  args: { token: v.string(), runId: v.id("runs") },
  handler: async (ctx, { token, runId }) => {
    await requireAdmin(ctx, token);
    const run = await ctx.db.get(runId);
    if (!run) throw new Error("Run not found.");

    // Keep the owner's batch progress truthful after the deletion.
    const batch = await ctx.db
      .query("batches")
      .withIndex("by_user", (q) => q.eq("userId", run.userId))
      .unique();
    if (batch && batch.runIds.includes(runId)) {
      const done = Math.max(0, batch.done - 1);
      await ctx.db.patch(batch._id, {
        done,
        pass: Math.max(0, batch.pass - (run.verdict === "pass" ? 1 : 0)),
        fail: Math.max(0, batch.fail - (run.verdict === "fail" ? 1 : 0)),
        totalChars: Math.max(0, batch.totalChars - (run.expectedLen || 0)),
        totalBytes: Math.max(0, batch.totalBytes - (run.expectedBytes || 0)),
        runIds: batch.runIds.filter((id) => id !== runId),
        complete: done >= batch.target,
      });
    }

    await ctx.db.delete(runId);
    return "ok";
  },
});

/* ---------- blog CRUD (admin) ---------- */

export const listPosts = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    await requireAdmin(ctx, token);
    const posts = await ctx.db.query("blogs").order("desc").take(100);
    return posts;
  },
});

export const createPost = mutation({
  args: {
    token: v.string(),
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
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.token);
    const { token: _token, authorId, ...post } = args;
    const id = await ctx.db.insert("blogs", { authorId, ...post });
    return id;
  },
});

export const updatePost = mutation({
  args: {
    token: v.string(),
    id: v.id("blogs"),
    title: v.string(),
    slug: v.string(),
    excerpt: v.optional(v.string()),
    bodyHtml: v.string(),
    category: v.optional(v.string()),
    status: v.string(),
    publishedAt: v.optional(v.number()),
    updatedAt: v.number(),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.token);
    await ctx.db.patch(args.id, {
      title: args.title,
      slug: args.slug,
      excerpt: args.excerpt,
      bodyHtml: args.bodyHtml,
      category: args.category,
      status: args.status,
      publishedAt: args.publishedAt,
      updatedAt: args.updatedAt,
    });
    return "ok";
  },
});

export const deletePost = mutation({
  args: { token: v.string(), id: v.id("blogs") },
  handler: async (ctx, { token, id }) => {
    await requireAdmin(ctx, token);
    await ctx.db.delete(id);
    return "ok";
  },
});

export const setPostStatus = mutation({
  args: { token: v.string(), id: v.id("blogs"), status: v.string(), publishedAt: v.optional(v.number()) },
  handler: async (ctx, { token, id, status, publishedAt }) => {
    await requireAdmin(ctx, token);
    await ctx.db.patch(id, { status, ...(publishedAt ? { publishedAt } : {}) });
    return "ok";
  },
});

/* ---------- image upload (website-driven, admin-only) ---------- */

export const generateUploadUrl = mutation({
  args: { token: v.string(), mimeType: v.string(), name: v.string() },
  handler: async (ctx, { token, mimeType, name }) => {
    await requireAdmin(ctx, token);
    const url = await ctx.storage.generateUploadUrl();
    return { url };
  },
});

export const getImageUrl = mutation({
  args: { token: v.string(), storageId: v.id("storage") },
  handler: async (ctx, { token, storageId }) => {
    await requireAdmin(ctx, token);
    const url = await ctx.storage.getUrl(storageId);
    return { url };
  },
});

export const seedBlogs = internalMutation({
  args: {},
  handler: async (ctx) => {
    const adminEmail = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
    const admin = adminEmail
      ? await ctx.db.query("users").withIndex("by_email", (q) => q.eq("email", adminEmail)).unique()
      : null;
    const candidates = await ctx.db.query("users").collect();
    const author = admin || candidates.find((u) => u.isAdmin) || candidates[0];
    const authorId = author ? author._id : undefined;
    if (!authorId) throw new Error("No users to seed posts for.");

    const now = Date.now();
    const DAY = 24 * 60 * 60 * 1000;

    const posts = [
      {
        authorId,
        title: "What the Rock Benchmark Actually Measures",
        slug: "what-the-rock-benchmark-measures",
        excerpt: "A transparent benchmark for evaluating memory, recall, and consistency in AI systems — and how we removed the judge.",
        bodyHtml: [
          "<p class=\"mb-6\">Most benchmarks work like a classroom: a model answers a set of questions, and then another model — usually a larger, more expensive one — grades the answers. The problem is that the grader is the same kind of system it is grading. It forgets, it improvises, and it is confidently wrong in ways that are hard to see.</p>",
          "<p class=\"mb-6\">Rock Bench takes the grader out of the loop entirely. Every response is compared character-for-character against a fixed, required output. There is no interpretation, no partial credit, and no opinion about what an answer <em>probably</em> meant. An answer either reproduces the required bytes or it does not.</p>",
          "<blockquote class=\"my-10 pl-6 border-l-2 border-oirie-forest text-[22px] sm:text-[26px] leading-[1.4] text-oirie-ink\">No opinions. No interpretation. Pass or fail, with proof attached to every run.</blockquote>",
          "<p class=\"mb-6\">That single design choice is what makes the benchmark measurable. When a model claims to remember something from earlier in a conversation, we can check whether it recalls the exact fact, the exact timestamp, and the exact constraint — not a paraphrase that happens to sound right.</p>",
          "<p class=\"mb-6\">The benchmark tracks three things. <strong>Recall</strong> is whether the model reproduces required information across turns and long contexts. <strong>Consistency</strong> is whether it contradicts itself when the same fact comes up again. <strong>Drift</strong> is how quickly state decays as a conversation grows.</p>",
          "<p class=\"mb-6\">Because the reference state is fixed and the comparison is deterministic, any two people running the same suite against the same model get the same result. That is the whole point. A memory test you cannot reproduce is not a measurement — it is an anecdote.</p>",
          "<p class=\"mb-6\">The result is a benchmark that behaves less like an opinion poll and more like a unit test. It is the difference between asking “did that feel right?” and asking “did the bytes match?” Only one of those scales.</p>",
        ].join(""),
        category: "Methodology",
        status: "published",
        publishedAt: now - 9 * DAY,
        createdAt: now - 9 * DAY,
        updatedAt: now - 9 * DAY,
      },
      {
        authorId,
        title: "Inside the Open Leaderboard",
        slug: "open-leaderboard-methodology",
        excerpt: "10,088,169 characters reproduced verbatim across 274 tests with zero failures. SHA-256 verified.",
        bodyHtml: [
          "<p>The open leaderboard is the public scoreboard, and its numbers are only as good as the verification behind them. When Rock Bench publishes a result, it publishes the run — the input, the expected output, and the deterministic comparison that produced the verdict.</p>",
          "<p>To date, the benchmark has reproduced <strong>10,088,169 characters</strong> verbatim across 274 tests with zero failures. Every one of those runs ended in a pass or fail decision backed by an exact comparison, not by a judge with a gut feeling.</p>",
          "<blockquote class=\"my-10 pl-6 border-l-2 border-oirie-forest text-[22px] sm:text-[26px] leading-[1.4] text-oirie-ink\">The system delivers perfect recall at scale.</blockquote>",
          "<p>What makes the leaderboard interesting is not just the scores. It is the trail. Each entry carries the evidence trail: seed identifiers, diff passes, verifier versions, and the final SHA-256 of the response. Anyone can pull the run, replay it, and watch the same bytes produce the same verdict.</p>",
          "<p>That is the standard we hold ourselves to, and it is the standard the field needs. Memory claims are easy to make and hard to prove. The open leaderboard exists so the claims have somewhere to live, and the verification exists so they cannot drift into marketing.</p>",
        ].join(""),
        category: "Results",
        status: "published",
        publishedAt: now - 3 * DAY,
        createdAt: now - 3 * DAY,
        updatedAt: now - 3 * DAY,
      },
      {
        authorId,
        title: "Why Deterministic Verification Matters",
        slug: "why-deterministic-verification-matters",
        excerpt: "Every answer compared character-for-character against a fixed required output. No opinions. No interpretation.",
        bodyHtml: [
          "<p>If you ask a model to grade another model, you have not built a test. You have built a conversation between two systems that are equally likely to be wrong. Deterministic verification is the alternative: a fixed expected output, compared byte for byte, with no room for a grader to have an opinion.</p>",
          "<p>The difference shows up the moment results need to be trusted. A graded answer carries the grader’s uncertainty with it. A verified answer carries only the comparison. One is a judgment; the other is a fact you can point at.</p>",
          "<blockquote class=\"my-10 pl-6 border-l-2 border-oirie-forest text-[22px] sm:text-[26px] leading-[1.4] text-oirie-ink\">A memory test you cannot reproduce is not a measurement — it is an anecdote.</blockquote>",
          "<p>Determinism also makes results portable. Because the reference state never changes, two people running the same suite against the same model will get the same pass or fail. There is no seed to argue about, no prompt drift, no “it depends on how you ask.” The comparison is the same every time.</p>",
          "<p>This is why every Rock Bench run attaches proof: the exact input, the exact required output, and the exact comparison that produced the verdict. When a run passes, you can see precisely what matched. When it fails, you can see precisely where it diverged.</p>",
          "<p>None of this is exotic. It is how software has always been tested. The novelty is applying that discipline to model memory — and refusing to let a model be the judge of its own recall.</p>",
        ].join(""),
        category: "Verification",
        status: "published",
        publishedAt: now - 5 * DAY,
        createdAt: now - 5 * DAY,
        updatedAt: now - 5 * DAY,
      },
    ];

    let inserted = 0;
    for (const p of posts) {
      const existing = await ctx.db
        .query("blogs")
        .withIndex("by_slug", (q) => q.eq("slug", p.slug))
        .unique();
      if (existing) continue;
      await ctx.db.insert("blogs", p);
      inserted += 1;
    }
    return { inserted };
  },
});
