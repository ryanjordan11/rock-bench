"use node";

import { action } from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import { scryptSync, randomBytes, timingSafeEqual } from "node:crypto";

/* ---------- sign up ---------- */

export const signUp = action({
  args: { email: v.string(), password: v.string(), name: v.optional(v.string()), isAdmin: v.optional(v.boolean()) },
  handler: async (ctx, { email, password, name, isAdmin }) => {
    const normalized = (email || "").trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(normalized)) throw new Error("Enter a valid email address.");
    if (!password || password.length < 8) throw new Error("Password must be at least 8 characters.");
    const salt = randomBytes(16).toString("hex");
    const hash = scryptSync(password, salt, 64).toString("hex");
    const token = randomBytes(32).toString("hex");
    const displayName = (name || "").trim() || normalized.split("@")[0];
    const adminEmail = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
    const makeAdmin = isAdmin === true || normalized === adminEmail;
    const result = await ctx.runMutation(internal.rbAuth.createSessionForNewUser, {
      email: normalized,
      passwordHash: hash,
      passwordSalt: salt,
      name: displayName,
      token,
      now: Date.now(),
      isAdmin: makeAdmin,
    });
    if (result === "email_taken") throw new Error("That email already has an account.");
    return { token, name: displayName, email: normalized };
  },
});

/* ---------- sign in ---------- */

export const signIn = action({
  args: { email: v.string(), password: v.string() },
  handler: async (ctx, { email, password }) => {
    const normalized = (email || "").trim().toLowerCase();
    const user = await ctx.runQuery(internal.rbAuth.getUserByEmail, { email: normalized });
    if (!user) throw new Error("No account with that email.");
    const test = scryptSync(password || "", user.passwordSalt, 64);
    const stored = Buffer.from(user.passwordHash, "hex");
    if (test.length !== stored.length || !timingSafeEqual(test, stored)) {
      throw new Error("Wrong password.");
    }
    const adminEmail = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
    if (normalized === adminEmail) {
      await ctx.runMutation(internal.rbAuth.patchUser, { userId: user._id, isAdmin: true });
    }
    const token = randomBytes(32).toString("hex");
    const now = Date.now();
    await ctx.runMutation(internal.rbAuth.createSession, {
      userId: user._id,
      token,
      now,
    });
    return { token, name: user.name, email: user.email };
  },
});
