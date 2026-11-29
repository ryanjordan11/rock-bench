import { mutation, query, internalMutation, internalQuery } from "./_generated/server";
import { v } from "convex/values";

const SESSION_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

/* Validates a session token and returns the userId. Throws if signed out or expired. */
export async function requireUserId(ctx, token) {
  if (!token) throw new Error("You are signed out. Sign in again.");
  const session = await ctx.db
    .query("sessions")
    .withIndex("by_token", (q) => q.eq("token", token))
    .unique();
  if (!session || session.expiresAt < Date.now()) {
    throw new Error("You are signed out. Sign in again.");
  }
  return session.userId;
}

/* ---------- sign out / me ---------- */

export const createSessionForNewUser = internalMutation({
  args: {
    email: v.string(),
    passwordHash: v.string(),
    passwordSalt: v.string(),
    name: v.string(),
    token: v.string(),
    now: v.number(),
    isAdmin: v.optional(v.boolean()),
  },
  handler: async (ctx, { email, passwordHash, passwordSalt, name, token, now, isAdmin }) => {
    const existing = await ctx.db
      .query("users")
      .withIndex("by_email", (q) => q.eq("email", email))
      .unique();
    if (existing) return "email_taken";
    const userId = await ctx.db.insert("users", {
      email,
      passwordHash,
      passwordSalt,
      name,
      createdAt: now,
      isAdmin: isAdmin === true,
    });
    await ctx.db.insert("sessions", {
      token,
      userId,
      createdAt: now,
      expiresAt: now + SESSION_DAYS * DAY_MS,
    });
    return "ok";
  },
});

export const patchUser = internalMutation({
  args: { userId: v.id("users"), isAdmin: v.optional(v.boolean()) },
  handler: async (ctx, { userId, isAdmin }) => {
    await ctx.db.patch(userId, { isAdmin });
    return "ok";
  },
});

export const getUserByEmail = internalQuery({
  args: { email: v.string() },
  handler: async (ctx, { email }) => {
    return await ctx.db
      .query("users")
      .withIndex("by_email", (q) => q.eq("email", email))
      .unique();
  },
});

export const createSession = internalMutation({
  args: { userId: v.id("users"), token: v.string(), now: v.number() },
  handler: async (ctx, { userId, token, now }) => {
    await ctx.db.insert("sessions", {
      token,
      userId,
      createdAt: now,
      expiresAt: now + SESSION_DAYS * DAY_MS,
    });
  },
});

export const signOut = mutation({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const session = await ctx.db
      .query("sessions")
      .withIndex("by_token", (q) => q.eq("token", token))
      .unique();
    if (session) await ctx.db.delete(session._id);
    return "ok";
  },
});

export const me = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const session = await ctx.db
      .query("sessions")
      .withIndex("by_token", (q) => q.eq("token", token))
      .unique();
    if (!session || session.expiresAt < Date.now()) return null;
    const user = await ctx.db.get(session.userId);
    if (!user) return null;
    return {
      _id: user._id,
      name: user.name,
      email: user.email,
      createdAt: user.createdAt,
      isAdmin: user.isAdmin === true,
    };
  },
});
