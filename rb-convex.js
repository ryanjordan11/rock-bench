/* Rock Bench · Convex client (script-tag, no build step) */
(function () {
  const CONVEX_URL = "https://precious-terrier-226.convex.cloud";
  const TOKEN_KEY = "rb_session";
  const USER_KEY = "rb_user";
  const LEGACY_RUNS_KEY = "rb_runs";
  const IMPORT_FLAG = "rb_imported";

  let http = null;
  function client() {
    if (!http) http = new convex.ConvexHttpClient(CONVEX_URL);
    return http;
  }
  function getToken() {
    try { return localStorage.getItem(TOKEN_KEY); } catch (e) { return null; }
  }
  function setToken(t) {
    try {
      if (t) localStorage.setItem(TOKEN_KEY, t);
      else localStorage.removeItem(TOKEN_KEY);
    } catch (e) { /* private mode */ }
  }
  function cacheUser(u) {
    try {
      if (u) localStorage.setItem(USER_KEY, JSON.stringify(u));
      else localStorage.removeItem(USER_KEY);
    } catch (e) { /* ignore */ }
  }
  function errMsg(e) {
    const m = e && e.message ? String(e.message) : String(e);
    return m.replace(/^Uncaught Error: /, "").replace(/^Error: /, "");
  }

  const RB = {
    CONVEX_URL,
    isConfigured: function () { return true; },
    getToken,
    signedIn: function () { return !!getToken(); },

    /* ---------- auth ---------- */
    signUp: async function (email, password, name) {
      const r = await client().action("rbAuthActions:signUp", { email, password, name: name || undefined });
      setToken(r.token);
      cacheUser({ name: r.name, email: r.email, since: new Date().toISOString() });
      return r;
    },
    signIn: async function (email, password) {
      const r = await client().action("rbAuthActions:signIn", { email, password });
      setToken(r.token);
      cacheUser({ name: r.name, email: r.email, since: new Date().toISOString() });
      return r;
    },
    me: async function () {
      const t = getToken();
      if (!t) return null;
      try {
        const u = await client().query("rbAuth:me", { token: t });
        if (!u) { setToken(null); cacheUser(null); return null; }
        cacheUser(u);
        return u;
      } catch (e) { return null; }
    },
    signOut: async function () {
      const t = getToken();
      if (t) { try { await client().mutation("rbAuth:signOut", { token: t }); } catch (e) { /* ignore */ } }
      setToken(null);
      cacheUser(null);
    },

    /* ---------- runs ---------- */
    recordRun: async function (run) {
      const payload = {
        token: getToken(),
        prompt: run.prompt || undefined,
        model: run.model || undefined,
        verdict: run.verdict,
        expectedLen: run.expectedLen,
        actualLen: run.actualLen,
        expectedBytes: run.expectedBytes == null ? undefined : run.expectedBytes,
        actualBytes: run.actualBytes == null ? undefined : run.actualBytes,
        totalDiffs: run.totalDiffs,
        firstDiff: run.firstDiff == null ? undefined : run.firstDiff,
        expectedHash: run.expectedHash,
        actualHash: run.actualHash,
        snippet: run.snippet || undefined,
        screenshots: run.screenshots && run.screenshots.length ? run.screenshots : undefined,
        youtube: run.youtube || undefined,
        createdAt: run.createdAtISO ? Date.parse(run.createdAtISO) : undefined,
      };
      const id = await client().mutation("rbData:recordRun", payload);
      return String(id);
    },
    getMyRuns: async function () {
      const t = getToken();
      if (!t) return [];
      try {
        const runs = await client().query("rbData:getMyRuns", { token: t });
        /* map server docs back to the run shape pages expect */
        return runs.map((r) => ({
          id: r._id,
          model: r.model || "",
          prompt: r.prompt || "",
          createdAtISO: new Date(r.createdAt).toISOString(),
          verdict: r.verdict,
          expectedLen: r.expectedLen,
          actualLen: r.actualLen,
          expectedBytes: r.expectedBytes == null ? null : r.expectedBytes,
          actualBytes: r.actualBytes == null ? null : r.actualBytes,
          totalDiffs: r.totalDiffs,
          firstDiff: r.firstDiff == null ? null : r.firstDiff,
          expectedHash: r.expectedHash,
          actualHash: r.actualHash,
          snippet: r.snippet || "",
          screenshots: r.screenshots || [],
          youtube: r.youtube || "",
          disputed: !!r.disputed,
          disputeReason: r.disputeReason || null,
          disputedAt: r.disputedAt ? new Date(r.disputedAt).toISOString() : null,
        }));
      } catch (e) {
        if (errMsg(e).indexOf("signed out") !== -1) { setToken(null); cacheUser(null); }
        throw new Error(errMsg(e));
      }
    },
    disputeRun: async function (runId, reason) {
      return await client().mutation("rbData:disputeRun", { token: getToken(), runId, reason });
    },

    /* ---------- batch ---------- */
    getMyBatch: async function () {
      const t = getToken();
      if (!t) return null;
      try {
        const b = await client().query("rbData:getMyBatch", { token: t });
        if (!b) return null;
        return {
          target: b.target,
          done: b.done,
          pass: b.pass,
          fail: b.fail,
          totalChars: b.totalChars,
          totalBytes: b.totalBytes,
          runIds: b.runIds.map(String),
          startedAtISO: new Date(b.startedAt).toISOString(),
          complete: b.complete,
        };
      } catch (e) { return null; }
    },
    startBatch: async function (target) {
      return await client().mutation("rbData:startBatch", { token: getToken(), target });
    },
    clearBatch: async function () {
      return await client().mutation("rbData:clearBatch", { token: getToken() });
    },

    /* ---------- leaderboard ---------- */
    leaderboard: async function () {
      return await client().query("rbData:leaderboard", {});
    },

    /* ---------- one-time migration of old local runs ---------- */
    maybeImportLocalRuns: async function () {
      let legacy = null;
      try { legacy = JSON.parse(localStorage.getItem(LEGACY_RUNS_KEY) || "null"); } catch (e) { legacy = null; }
      if (!getToken() || !legacy || !legacy.length) return 0;
      try { if (localStorage.getItem(IMPORT_FLAG) === "1") return 0; } catch (e) { /* ignore */ }
      const n = await client().mutation("rbData:importLocalRuns", { token: getToken(), runs: legacy });
      try { localStorage.setItem(IMPORT_FLAG, "1"); } catch (e) { /* ignore */ }
      return n;
    },

    /* ---------- public blog ---------- */
    listPublished: async function () {
      try { return (await client().query("rbData:listPublished", {})) || []; }
      catch (e) { return []; }
    },
    getPostBySlug: async function (slug) {
      try { return await client().query("rbData:getPostBySlug", { slug }); }
      catch (e) { return null; }
    },

    /* ---------- admin ---------- */
    adminOverview: async function () { return await client().query("rbAdmin:overview", { token: getToken() }); },
    adminListUsers: async function () { return await client().query("rbAdmin:listUsers", { token: getToken() }); },
    adminSetUserAdmin: async function (userId, isAdmin) { return await client().mutation("rbAdmin:setUserAdmin", { token: getToken(), userId, isAdmin }); },
    adminListRuns: async function () { return await client().query("rbAdmin:listRuns", { token: getToken() }); },
    adminListBatches: async function () { return await client().query("rbAdmin:listBatches", { token: getToken() }); },
    adminResolveDispute: async function (runId) { return await client().mutation("rbAdmin:resolveDispute", { token: getToken(), runId }); },
    adminDeleteRun: async function (runId) { return await client().mutation("rbAdmin:deleteRun", { token: getToken(), runId }); },
    adminListPosts: async function () { return await client().query("rbAdmin:listPosts", { token: getToken() }); },
    adminCreatePost: async function (post) { return await client().mutation("rbAdmin:createPost", { token: getToken(), ...post }); },
    adminUpdatePost: async function (post) { return await client().mutation("rbAdmin:updatePost", { token: getToken(), ...post }); },
    adminDeletePost: async function (id) { return await client().mutation("rbAdmin:deletePost", { token: getToken(), id }); },
    adminSetPostStatus: async function (id, status, publishedAt) { return await client().mutation("rbAdmin:setPostStatus", { token: getToken(), id, status, publishedAt }); },
    adminGenerateUploadUrl: async function (mimeType, name) { const r = await client().mutation("rbAdmin:generateUploadUrl", { token: getToken(), mimeType, name }); return r.url; },
    adminGetImageUrl: async function (storageId) { const r = await client().mutation("rbAdmin:getImageUrl", { token: getToken(), storageId }); return r.url; },
  };

  window.RB = RB;
})();
