import assert from "node:assert/strict";
import { test } from "node:test";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { createWorker, verifyGoogle } from "../server/worker.mjs";
import { createTestDatabase } from "./helpers/d1-fixture.mjs";

const base = "https://preview.example.test";
const keys = await generateKeyPair("RS256");
const audience = "test.apps.googleusercontent.com";

function environment() {
  const { binding: DB } = createTestDatabase();
  return {
    PUBLIC_ORIGIN: base, GOOGLE_CLIENT_ID: audience, GOOGLE_CLIENT_SECRET: "test-secret",
    ADMIN_GOOGLE_SUBJECTS: "admin-123", DB,
    ASSETS: { fetch: () => new Response("Static assets") },
  };
}

function fakeGoogle(subject = "account-123") {
  const requests = [];
  const scope = { state: null, nonce: null, subject };
  const worker = createWorker({
    async exchange(url, options) {
      requests.push({ url, params: new URLSearchParams(options.body) });
      return Response.json({ id_token: await token(scope.subject, scope.nonce) });
    },
    verify: (encoded, client, nonce) => verifyGoogle(encoded, client, nonce, keys.publicKey),
  });
  return { worker, requests, scope };
}

function token(subject, nonce, claims = {}) {
  return new SignJWT({ nonce, email_verified: true, email: "user@example.test", name: "Sample User", ...claims })
    .setProtectedHeader({ alg: "RS256" }).setAudience(audience).setIssuer("https://accounts.google.com")
    .setSubject(subject).setIssuedAt().setExpirationTime("5m").sign(keys.privateKey);
}

const cookiePart = header => header.split(";", 1)[0];
function send(worker, env, path, options) {
  return worker.fetch(new Request(base + path, options), env);
}

async function begin(google, env) {
  const start = await send(google.worker, env, "/auth/google");
  assert.equal(start.status, 303);
  const location = new URL(start.headers.get("Location"));
  assert.equal(location.origin, "https://accounts.google.com");
  assert.equal(location.searchParams.get("code_challenge_method"), "S256");
  assert.equal(location.searchParams.get("redirect_uri"), base + "/auth/callback");
  google.scope.state = location.searchParams.get("state");
  google.scope.nonce = location.searchParams.get("nonce");
  const privateCookie = start.headers.get("Set-Cookie");
  assert.match(privateCookie, /HttpOnly; Secure; SameSite=Lax/);
  return { state: google.scope.state, loginCookie: cookiePart(privateCookie), challenge: location.searchParams.get("code_challenge") };
}

async function signIn(google, env) {
  const { state, loginCookie, challenge } = await begin(google, env);
  const path = `/auth/callback?code=test&state=${state}`;
  const callback = await send(google.worker, env, path, { headers: { cookie: loginCookie } });
  assert.equal(callback.headers.get("Location"), "/studio");
  const cookies = callback.headers.getSetCookie();
  const session = cookies.find(value => value.startsWith("__Host-pdffun-session="));
  assert.match(session, /HttpOnly; Secure; SameSite=Lax/);
  const verifier = google.requests.at(-1).params.get("code_verifier");
  const result = Buffer.from(await crypto.subtle.digest("SHA-256", Buffer.from(verifier))).toString("base64url");
  assert.equal(result, challenge);
  const replay = await send(google.worker, env, path, { headers: { cookie: loginCookie } });
  assert.match(replay.headers.get("Location"), /login=failed/);
  return cookiePart(session);
}

test("sign-up through verified Google login creates a session and blocks state replay", async () => {
  const env = environment();
  const google = fakeGoogle();
  const cookie = await signIn(google, env);
  const session = await send(google.worker, env, "/api/me", { headers: { cookie } });
  assert.equal(session.status, 200);
  assert.deepEqual(await session.json(), { email: "user@example.test", name: "Sample User", subject: "account-123", isAdmin: false });
  const wrongState = await send(google.worker, env, "/auth/callback?state=wrong&code=test", { headers: { cookie } });
  assert.match(wrongState.headers.get("Location"), /login=failed/);
  assert.equal(google.requests.length, 1);
});

test("Google verification rejects an unverified email, a wrong nonce, or a wrong audience", async () => {
  await assert.rejects(verifyGoogle(await token("account", "good", { email_verified: false }), audience, "good", keys.publicKey));
  await assert.rejects(verifyGoogle(await token("account", "good"), audience, "bad", keys.publicKey));
  await assert.rejects(verifyGoogle(await token("account", "good"), "other-client", "good", keys.publicKey));
});

test("admin requires a current session, a server allowlisted subject and same-origin mutation", async () => {
  const env = environment();
  const google = fakeGoogle();
  const userCookie = await signIn(google, env);
  assert.equal((await send(google.worker, env, "/admin")).status, 401);
  assert.equal((await send(google.worker, env, "/admin", { headers: { cookie: userCookie } })).status, 403);
  google.scope.subject = "admin-123";
  const adminCookie = await signIn(google, env);

  const request = origin => ({ method: "POST", headers: { cookie: adminCookie, origin },
    body: new URLSearchParams({ subject: "account-123", action: "disable" }) });
  assert.equal((await send(google.worker, env, "/api/admin/access", request("https://other.example.test"))).status, 403);
  assert.equal((await send(google.worker, env, "/api/admin/access", request(base))).status, 303);
  assert.equal((await send(google.worker, env, "/api/me", { headers: { cookie: userCookie } })).status, 401);
  const admin = await send(google.worker, env, "/admin", { headers: { cookie: adminCookie } });
  assert.equal(admin.status, 200);
  assert.equal(admin.headers.get("Cache-Control"), "no-store");
  assert.match(await admin.text(), /disable · user@example.test/);
});

test("logout deletes the stored session and revokes Super Admin access", async () => {
  const env = environment();
  const google = fakeGoogle("admin-123");
  const cookie = await signIn(google, env);
  const sessionCount = async () => (await env.DB.prepare("SELECT COUNT(*) AS count FROM sessions").bind().first()).count;
  assert.equal(await sessionCount(), 1);
  assert.equal((await send(google.worker, env, "/admin", { headers: { cookie } })).status, 200);

  const logout = await send(google.worker, env, "/auth/logout", { method: "POST", headers: { origin: base, cookie } });
  assert.equal(logout.status, 303);
  assert.match(logout.headers.get("Set-Cookie"), /Max-Age=0/);
  assert.equal(await sessionCount(), 0);
  assert.equal((await send(google.worker, env, "/api/me", { headers: { cookie } })).status, 401);
  assert.equal((await send(google.worker, env, "/admin", { headers: { cookie } })).status, 401);
});

test("admin session revocation is audited, idempotent, and restricted to non-admin targets", async () => {
  const env = environment();
  const google = fakeGoogle();
  const userCookie = await signIn(google, env);
  google.scope.subject = "admin-123";
  const adminCookie = await signIn(google, env);
  const api = (cookie, subject = "account-123") => send(google.worker, env, "/api/admin/access", {
    method: "POST", headers: { origin: base, ...(cookie ? { cookie } : {}) },
    body: new URLSearchParams({ subject, action: "revoke" }),
  });
  const signedOut = await api();
  assert.equal(signedOut.status, 401);
  assert.deepEqual(await signedOut.json(), { error: "Sign in required" });
  const regular = await api(userCookie);
  assert.equal(regular.status, 403);
  assert.deepEqual(await regular.json(), { error: "Administrator access required" });
  assert.equal((await api(adminCookie, "admin-123")).status, 409);
  assert.equal((await api(adminCookie)).status, 303);
  assert.equal((await api(adminCookie)).status, 303);
  assert.equal((await send(google.worker, env, "/api/me", { headers: { cookie: userCookie } })).status, 401);
  assert.equal((await send(google.worker, env, "/api/me", { headers: { cookie: adminCookie } })).status, 200);
  const audit = await env.DB.prepare("SELECT action, target FROM admin_events").all();
  assert.deepEqual(audit.results.map(row => [row.action, row.target]), [["revoke", "account-123"]]);
});

test("analytics fail closed before migration 0002 and recover without disturbing identity", async () => {
  const db = createTestDatabase({ analytics: false });
  const env = environment();
  env.DB = db.binding;
  env.USAGE_ANALYTICS_ENABLED = "true";
  env.ASSETS = { fetch: () => Response.json([["merge-pdf", "Merge PDF"]]) };
  const google = fakeGoogle("admin-123");
  const cookie = await signIn(google, env);
  const config = async () => (await send(google.worker, env, "/api/usage")).json();
  const post = () => send(google.worker, env, "/api/usage", {
    method: "POST", headers: { origin: base, "Content-Type": "text/plain" }, body: "merge-pdf",
  });
  try {
    assert.deepEqual(await config(), { enabled: false });
    assert.equal((await post()).status, 503);
    const before = await send(google.worker, env, "/admin", { headers: { cookie } });
    assert.equal(before.status, 200);
    assert.match(await before.text(), /temporarily unavailable/);

    db.applyUsageMigration();
    assert.deepEqual(await config(), { enabled: true });
    assert.equal((await post()).status, 204);
    assert.equal((await db.binding.prepare("SELECT COUNT(*) AS n FROM guest_tool_usage").bind().first()).n, 1);
    assert.equal((await db.binding.prepare("SELECT COUNT(*) AS n FROM users").bind().first()).n, 1);
    assert.equal((await send(google.worker, env, "/api/me", { headers: { cookie } })).status, 200);
  } finally {
    db.close();
  }
});

test("usage analytics store only daily guest and server-authenticated member counts", async () => {
  const env = environment();
  env.USAGE_ANALYTICS_ENABLED = "true";
  env.ASSETS = { fetch: () => Response.json([["merge-pdf", "Merge PDF"]]) };
  const google = fakeGoogle();
  const member = await signIn(google, env);
  google.scope.subject = "admin-123";
  const admin = await signIn(google, env);
  const post = (body, headers = {}) => send(google.worker, env, "/api/usage", {
    method: "POST", headers: { origin: base, "Content-Type": "text/plain", ...headers }, body,
  });

  assert.equal((await post("merge-pdf", { origin: "https://elsewhere.test" })).status, 403);
  assert.equal((await post("invalid-tool")).status, 400);
  assert.equal((await post("merge-pdf", { "Content-Type": "application/json" })).status, 400);
  assert.equal((await post("x".repeat(65))).status, 400);
  assert.equal((await post("merge-pdf", { "Sec-GPC": "1" })).status, 204);
  assert.equal((await post("merge-pdf", { DNT: "1" })).status, 204);
  assert.equal((await post("merge-pdf", { "X-Account": "spoofed" })).status, 204);
  assert.equal((await post("merge-pdf")).status, 204);
  assert.equal((await post("merge-pdf", { cookie: member })).status, 204);
  const guests = (await env.DB.prepare("SELECT * FROM guest_tool_usage").all()).results;
  assert.deepEqual(Object.keys(guests[0]).sort(), ["day", "runs", "tool"]);
  assert.deepEqual(guests.map(({ tool, runs }) => [tool, runs]), [["merge-pdf", 2]]);
  const members = (await env.DB.prepare("SELECT * FROM member_tool_usage").all()).results;
  assert.deepEqual(members.map(({ subject, tool, runs }) => [subject, tool, runs]), [["account-123", "merge-pdf", 1]]);
  const report = await send(google.worker, env, "/admin", { headers: { cookie: admin } });
  assert.match(await report.text(), /Usage analytics[\s\S]*Guest runs[\s\S]*Merge PDF/);
  assert.equal((await send(google.worker, env, "/admin", { headers: { cookie: member } })).status, 403);
});

test("usage collection defaults off and prunes aged rows on analytics activity", async () => {
  const env = environment();
  env.ASSETS = { fetch: () => Response.json([["merge-pdf", "Merge PDF"]]) };
  const google = fakeGoogle();
  const post = () => send(google.worker, env, "/api/usage", {
    method: "POST", headers: { origin: base, "Content-Type": "text/plain" }, body: "merge-pdf",
  });
  assert.deepEqual(await (await send(google.worker, env, "/api/usage")).json(), { enabled: false });
  assert.equal((await post()).status, 204);
  assert.equal((await env.DB.prepare("SELECT COUNT(*) AS n FROM guest_tool_usage").bind().first()).n, 0);
  await env.DB.prepare("INSERT INTO guest_tool_usage VALUES (?, ?, ?)").bind("2000-01-01", "merge-pdf", 99).run();
  env.USAGE_ANALYTICS_ENABLED = "true";
  assert.equal((await post()).status, 204);
  const rows = (await env.DB.prepare("SELECT runs FROM guest_tool_usage").all()).results;
  assert.deepEqual(rows.map(row => row.runs), [1]);
});

test("Google exchange rejection records only an allowlisted reason", async t => {
  const diagnostics = [];
  t.mock.method(console, "info", entry => diagnostics.push(JSON.parse(entry)));
  const env = environment();
  env.GOOGLE_CLIENT_ID = ` ${audience}\n`;
  env.GOOGLE_CLIENT_SECRET = " test-secret\n";
  const worker = createWorker({
    async exchange(url, request) {
      assert.equal(url, "https://oauth2.googleapis.com/token");
      assert.equal(request.headers["Content-Type"], "application/x-www-form-urlencoded");
      assert.equal(new URLSearchParams(request.body).get("client_id"), audience);
      assert.equal(new URLSearchParams(request.body).get("client_secret"), "test-secret");
      assert.equal(new URLSearchParams(request.body).get("redirect_uri"), base + "/auth/callback");
      return Response.json({ error: "invalid_client", error_description: "provider detail with private data" }, { status: 401 });
    },
  });
  const start = await send(worker, env, "/auth/google");
  const state = new URL(start.headers.get("Location")).searchParams.get("state");
  const credentials = { headers: { cookie: cookiePart(start.headers.get("Set-Cookie")) } };
  const path = `/auth/callback?state=${state}&code=fixture-code`;
  const absent = await send(worker, env, path);
  assert.equal(absent.headers.get("Location"), "/studio?login=failed");
  const rejected = await send(worker, env, path, credentials);
  assert.equal(rejected.headers.get("Location"), "/studio?login=failed");
  const replay = await send(worker, env, path, credentials);
  assert.equal(replay.headers.get("Location"), "/studio?login=failed");
  assert.deepEqual(diagnostics, [
    { event: "pdffun_google_oauth", stage: "transaction_cookie_missing_or_invalid" },
    { event: "pdffun_google_oauth", stage: "token_exchange_rejected", status: 401, reason: "invalid_client" },
    { event: "pdffun_google_oauth", stage: "transaction_expired_or_consumed" },
  ]);
  const result = await env.DB.prepare("SELECT COUNT(*) AS total FROM users").bind().first();
  assert.equal(result.total, 0);
});

test("the default OAuth transport preserves the Workers fetch receiver", async t => {
  const env = environment();
  const diagnostics = [];
  let received = false;
  t.mock.method(console, "info", entry => diagnostics.push(JSON.parse(entry)));
  t.mock.method(globalThis, "fetch", async function (request) {
    assert.equal(this, globalThis);
    assert.equal(request.url, "https://oauth2.googleapis.com/token");
    assert.equal(request.redirect, "manual");
    assert.equal((await request.formData()).get("grant_type"), "authorization_code");
    received = true;
    return Promise.resolve(Response.json({ error: "invalid_grant" }, { status: 400 }));
  });
  const worker = createWorker();
  const start = await send(worker, env, "/auth/google");
  const state = new URL(start.headers.get("Location")).searchParams.get("state");
  const result = await send(worker, env, `/auth/callback?state=${state}&code=fixture-code`, {
    headers: { cookie: cookiePart(start.headers.get("Set-Cookie")) },
  });
  assert.equal(result.headers.get("Location"), "/studio?login=failed");
  assert.equal(received, true);
  assert.deepEqual(diagnostics, [
    { event: "pdffun_google_oauth", stage: "token_exchange_rejected", status: 400, reason: "invalid_grant" },
  ]);
});

test("default token exchange and signing-key fetch complete sign-up in a receiver-sensitive runtime", async t => {
  const visits = [];
  const env = environment();
  const jwk = { ...await exportJWK(keys.publicKey), alg: "RS256", use: "sig" };
  let nonce;
  t.mock.method(globalThis, "fetch", async function (request) {
    assert.equal(this, globalThis);
    const { url } = request;
    visits.push(url);
    if (url === "https://oauth2.googleapis.com/token") {
      return Response.json({ id_token: await token("receiver-fixture", nonce) });
    }
    assert.equal(url, "https://www.googleapis.com/oauth2/v3/certs");
    return Response.json({ keys: [jwk] });
  });
  const worker = createWorker();
  const start = await send(worker, env, "/auth/google");
  const authorize = new URL(start.headers.get("Location"));
  nonce = authorize.searchParams.get("nonce");
  const callback = await send(worker, env, "/auth/callback?" + new URLSearchParams({
    state: authorize.searchParams.get("state"), code: "fixture-code",
  }), { headers: { cookie: cookiePart(start.headers.get("Set-Cookie")) } });
  assert.equal(callback.headers.get("Location"), "/studio");
  const session = callback.headers.getSetCookie().find(value => value.startsWith("__Host-pdffun-session="));
  assert.ok(session);
  const profile = await send(worker, env, "/api/me", { headers: { cookie: cookiePart(session) } });
  assert.equal(profile.status, 200);
  assert.equal((await profile.json()).subject, "receiver-fixture");
  assert.deepEqual(visits, ["https://oauth2.googleapis.com/token", "https://www.googleapis.com/oauth2/v3/certs"]);
});

test("Google token exchange never follows redirects or forwards credentials", async t => {
  const diagnostics = [];
  t.mock.method(console, "info", entry => diagnostics.push(JSON.parse(entry)));
  const env = environment();
  let exchanges = 0;
  const worker = createWorker({
    async exchange(url, request) {
      exchanges++;
      assert.equal(url, "https://oauth2.googleapis.com/token");
      assert.equal(request.redirect, "manual");
      return new Response(null, { status: 307, headers: { Location: "https://different.example.test/" } });
    },
  });
  const start = await send(worker, env, "/auth/google");
  const state = new URL(start.headers.get("Location")).searchParams.get("state");
  const callback = await send(worker, env, `/auth/callback?state=${state}&code=fixture-code`, {
    headers: { cookie: cookiePart(start.headers.get("Set-Cookie")) },
  });
  assert.equal(callback.headers.get("Location"), "/studio?login=failed");
  assert.equal(exchanges, 1);
  assert.deepEqual(diagnostics, [
    { event: "pdffun_google_oauth", stage: "token_exchange_redirect_refused", status: 307 },
  ]);
});
