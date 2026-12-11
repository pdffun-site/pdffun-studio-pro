import { createRemoteJWKSet, customFetch, jwtVerify } from "jose";

// Keep the native receiver for both the token POST and Google's signing keys.
const workerFetch = (url, init) => globalThis.fetch(new Request(url, init));
const googleKeys = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"), {
  [customFetch]: workerFetch,
});
const authorizeURL = "https://accounts.google.com/o/oauth2/v2/auth";
const tokenURL = "https://oauth2.googleapis.com/token";
const loginCookie = "__Host-pdffun-oauth";
const sessionCookie = "__Host-pdffun-session";
const loginTTL = 600;
const sessionTTL = 60 * 60 * 24 * 7;

const seconds = () => Math.floor(Date.now() / 1000);
const base64url = bytes => btoa(String.fromCharCode(...bytes)).replace(/=+$/g, "").replaceAll("+", "-").replaceAll("/", "_");
const random = () => base64url(crypto.getRandomValues(new Uint8Array(32)));
const digest = async text => base64url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))));
const cookie = (name, value, maxAge) =>
  `${name}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`;
const escapeHTML = text => String(text).replace(/[&<>"']/g, char => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" })[char]);
const oauthToken = /^[A-Za-z0-9_-]{43}$/;

function parseCookie(request, name) {
  const matches = (request.headers.get("cookie") || "").split(";").map(pair => pair.trim())
    .filter(pair => pair.startsWith(name + "="));
  if (matches.length !== 1) return null;
  const value = matches[0].slice(name.length + 1);
  return oauthToken.test(value) ? value : null;
}

const headers = {
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": "default-src 'none'; style-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
};
const json = (data, status = 200) => Response.json(data, { status, headers });
function redirect(location, ...cookies) {
  const response = new Response(null, { status: 303, headers: { ...headers, Location: location } });
  for (const entry of cookies) response.headers.append("Set-Cookie", entry);
  return response;
}

function configured(env, origin) {
  return !!(env.DB && googleClientId(env) && googleClientSecret(env) && env.PUBLIC_ORIGIN === origin && origin.startsWith("https://"));
}

const googleClientId = env => String(env.GOOGLE_CLIENT_ID || "").trim();
const googleClientSecret = env => String(env.GOOGLE_CLIENT_SECRET || "").trim();

const providerErrors = new Set([
  "access_denied", "interaction_required", "invalid_client", "invalid_grant", "invalid_request",
  "login_required", "redirect_uri_mismatch", "server_error", "temporarily_unavailable",
  "unauthorized_client", "unsupported_grant_type",
]);
const jwtErrors = new Set([
  "ERR_JWT_EXPIRED", "ERR_JWT_CLAIM_VALIDATION_FAILED", "ERR_JWS_SIGNATURE_VERIFICATION_FAILED",
  "ERR_JWKS_TIMEOUT", "ERR_JWKS_NO_MATCHING_KEY", "ERR_JWKS_MULTIPLE_MATCHING_KEYS", "ERR_JOSE_ALG_NOT_ALLOWED",
]);
const allowedProviderError = error => providerErrors.has(error) ? error : "other";
const reportAuth = (stage, detail = {}) => console.info(JSON.stringify({ event: "pdffun_google_oauth", stage, ...detail }));

function administrators(env) {
  return new Set((env.ADMIN_GOOGLE_SUBJECTS || "").split(",").map(subject => subject.trim()).filter(Boolean));
}

async function currentUser(request, env) {
  const token = parseCookie(request, sessionCookie);
  if (!token) return null;
  return env.DB.prepare(`
    SELECT u.subject, u.email, u.display_name FROM users u
    JOIN sessions s ON s.subject = u.subject
    WHERE s.id = ? AND s.expires_at > ? AND u.disabled = 0
  `).bind(await digest(token), seconds()).first();
}

async function beginLogin(env) {
  const state = random();
  const nonce = random();
  const verifier = random();
  const expiration = seconds();
  await env.DB.batch([
    env.DB.prepare("DELETE FROM login_requests WHERE expires_at <= ?").bind(expiration),
    env.DB.prepare("DELETE FROM sessions WHERE expires_at <= ?").bind(expiration),
    env.DB.prepare("INSERT INTO login_requests VALUES (?, ?, ?, ?)").bind(await digest(state), nonce, verifier, expiration + loginTTL),
  ]);
  const next = new URL(authorizeURL);
  next.search = new URLSearchParams({
    client_id: googleClientId(env), redirect_uri: env.PUBLIC_ORIGIN + "/auth/callback",
    response_type: "code", scope: "openid email profile", state, nonce,
    code_challenge: await digest(verifier), code_challenge_method: "S256",
  }).toString();
  return redirect(next.href, cookie(loginCookie, state, loginTTL));
}

async function finishLogin(request, url, env, exchange, verify) {
  const fail = (stage, detail) => {
    reportAuth(stage, detail);
    return redirect("/studio?login=failed", cookie(loginCookie, "", 0));
  };
  const providerError = url.searchParams.get("error");
  if (providerError) return fail("authorization_rejected", { reason: allowedProviderError(providerError) });
  const state = parseCookie(request, loginCookie);
  const code = url.searchParams.get("code");
  if (!state) return fail("transaction_cookie_missing_or_invalid");
  if (url.searchParams.getAll("state").length !== 1 || url.searchParams.get("state") !== state) return fail("state_mismatch");
  if (url.searchParams.getAll("code").length !== 1 || !code || code.length > 2048) return fail("authorization_code_missing_or_invalid");

  let row;
  try {
    row = await env.DB.prepare("DELETE FROM login_requests WHERE id = ? AND expires_at > ? RETURNING nonce, verifier")
      .bind(await digest(state), seconds()).first();
  } catch {
    return fail("transaction_lookup_failed");
  }
  if (!row) return fail("transaction_expired_or_consumed");

  let response;
  try {
    response = await exchange(tokenURL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
      body: new URLSearchParams({
        code, code_verifier: row.verifier, client_id: googleClientId(env),
        client_secret: googleClientSecret(env), redirect_uri: env.PUBLIC_ORIGIN + "/auth/callback",
        grant_type: "authorization_code",
      }).toString(),
      redirect: "manual",
    });
  } catch (error) {
    const message = typeof error?.message === "string" ? error.message : "";
    const reason = /illegal invocation|incorrect this reference|requires that 'this'/i.test(message) ? "fetch_receiver" :
      /certificate|tls|ssl/i.test(message) ? "tls" :
      /timed? out|timeout/i.test(message) ? "timeout" :
      /disallowed|not allowed|blocked/i.test(message) ? "outbound_policy" : "other";
    return fail("token_exchange_connection_failed", { reason });
  }

  if (response.redirected || response.type === "opaqueredirect" || (response.status >= 300 && response.status < 400)) {
    return fail("token_exchange_redirect_refused", { status: response.status });
  }

  let data;
  try {
    data = await response.json();
  } catch {
    return fail("token_exchange_non_json", { status: response.status });
  }
  if (!response.ok) {
    return fail("token_exchange_rejected", { status: response.status, reason: allowedProviderError(data?.error) });
  }
  if (typeof data?.id_token !== "string") return fail("id_token_missing");

  let profile;
  try {
    profile = await verify(data.id_token, googleClientId(env), row.nonce);
  } catch (error) {
    return fail("id_token_verification_failed", { reason: jwtErrors.has(error?.code) ? error.code : "other" });
  }

  const token = random();
  const time = seconds();
  const previous = parseCookie(request, sessionCookie);
  const changes = [
    env.DB.prepare(`INSERT INTO users(subject, email, display_name, created_at)
      VALUES (?, ?, ?, ?) ON CONFLICT(subject) DO UPDATE SET email = excluded.email, display_name = excluded.display_name
      WHERE users.disabled = 0`).bind(profile.sub, profile.email.slice(0, 320), String(profile.name || "").slice(0, 120), time),
    env.DB.prepare(`INSERT INTO sessions(id, subject, expires_at)
      SELECT ?, subject, ? FROM users WHERE subject = ? AND disabled = 0`).bind(await digest(token), time + sessionTTL, profile.sub),
  ];
  if (previous) changes.unshift(env.DB.prepare("DELETE FROM sessions WHERE id = ?").bind(await digest(previous)));
  try {
    const results = await env.DB.batch(changes);
    if (!results.at(-1)?.meta?.changes) return fail("session_not_created");
  } catch {
    return fail("account_or_session_write_failed");
  }
  reportAuth("complete");
  return redirect("/studio", cookie(loginCookie, "", 0), cookie(sessionCookie, token, sessionTTL));
}

export async function verifyGoogle(token, audience, nonce, keys = googleKeys) {
  const { payload } = await jwtVerify(token, keys, {
    issuer: ["https://accounts.google.com", "accounts.google.com"],
    audience, algorithms: ["RS256"], requiredClaims: ["sub", "iat", "exp", "nonce"], maxTokenAge: "10m",
  });
  if (payload.nonce !== nonce || payload.email_verified !== true || typeof payload.email !== "string" ||
      !payload.email.includes("@") || typeof payload.sub !== "string" || !payload.sub || payload.sub.length > 255 ||
      (Array.isArray(payload.aud) && payload.aud.length > 1 && payload.azp !== audience) ||
      (payload.azp && payload.azp !== audience)) {
    throw Error("Invalid Google identity claims");
  }
  return payload;
}

async function adminPanel(env) {
  const [totals, latest] = await Promise.all([
    env.DB.prepare(`
      SELECT (SELECT COUNT(*) FROM users) AS accounts,
             (SELECT COUNT(*) FROM users WHERE disabled = 1) AS disabled,
             (SELECT COUNT(*) FROM sessions WHERE expires_at > ?) AS sessions
    `).bind(seconds()).first(),
    env.DB.prepare("SELECT action, target, created_at FROM admin_events ORDER BY id DESC LIMIT 20").all(),
  ]);
  const rows = latest.results.map(event =>
    `<li>${escapeHTML(event.action)} · ${escapeHTML(event.target)} · ${new Date(event.created_at * 1000).toISOString()}</li>`);
  const body = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Super Admin | PDFFun</title><link rel="stylesheet" href="/v6.css"><link rel="stylesheet" href="/hybrid.css"></head><body class="premium-inner"><main><a href="/studio">My workspace</a><h1>Super Admin</h1><dl><dt>Registered accounts</dt><dd>${totals.accounts}</dd><dt>Disabled accounts</dt><dd>${totals.disabled}</dd><dt>Active sessions</dt><dd>${totals.sessions}</dd></dl><h2>Account access</h2><form method="post" action="/api/admin/access"><label>Google account subject <input name="subject" required maxlength="255"></label><br><button type="submit" name="action" value="disable">Disable account</button> <button type="submit" name="action" value="enable">Enable account</button></form><h2>Recent admin actions</h2><ul>${rows.join("") || "<li>No recent actions</li>"}</ul></main></body></html>`;
  // Same-origin form navigation needs an Origin header for the admin CSRF check.
  return new Response(body, { headers: {
    ...headers, "Referrer-Policy": "same-origin", "Content-Type": "text/html; charset=utf-8",
  } });
}

async function updateAccess(request, env, admin, allowedAdmins) {
  if (request.headers.get("origin") !== env.PUBLIC_ORIGIN) return json({ error: "Forbidden origin" }, 403);
  if (!(request.headers.get("content-type") || "").startsWith("application/x-www-form-urlencoded")) {
    return json({ error: "Invalid form content type" }, 415);
  }
  const form = await request.formData();
  const target = form.get("subject");
  const action = form.get("action");
  if (typeof target !== "string" || !target || target.length > 255 || !["enable", "disable"].includes(action)) {
    return json({ error: "Invalid account or action" }, 400);
  }
  if (allowedAdmins.has(target)) return json({ error: "Administrator access is managed in server settings" }, 409);
  const disabled = Number(action === "disable");
  const now = seconds();
  const changes = [
    env.DB.prepare(`INSERT INTO admin_events(actor, target, action, created_at)
      SELECT ?, subject, ?, ? FROM users WHERE subject = ? AND disabled != ?`).bind(admin.subject, action, now, target, disabled),
    env.DB.prepare("UPDATE users SET disabled = ? WHERE subject = ? AND disabled != ?").bind(disabled, target, disabled),
  ];
  if (disabled) changes.push(env.DB.prepare("DELETE FROM sessions WHERE subject = ?").bind(target));
  await env.DB.batch(changes);
  return redirect("/admin");
}

export function createWorker({ exchange = workerFetch, verify = verifyGoogle } = {}) {
  return {
    async fetch(request, env) {
      const url = new URL(request.url);
      const path = url.pathname;
      const method = request.method;
      if (path === "/api/auth-config" && method === "GET") return json({ google: configured(env, url.origin) });
      if (!path.startsWith("/auth/") && !path.startsWith("/api/") && path !== "/admin") return env.ASSETS.fetch(request);
      if (!configured(env, url.origin)) return json({ error: "Identity service unavailable" }, 503);

      if (path === "/auth/google" && method === "GET") return beginLogin(env);
      if (path === "/auth/callback" && method === "GET") return finishLogin(request, url, env, exchange, verify);
      if (path === "/auth/logout" && method === "POST") {
        if (request.headers.get("origin") !== env.PUBLIC_ORIGIN) return json({ error: "Forbidden origin" }, 403);
        const token = parseCookie(request, sessionCookie);
        if (token) await env.DB.prepare("DELETE FROM sessions WHERE id = ?").bind(await digest(token)).run();
        return redirect("/studio", cookie(sessionCookie, "", 0));
      }
      const user = await currentUser(request, env);
      const allowedAdmins = administrators(env);
      const isAdmin = !!user && allowedAdmins.has(user.subject);
      if (path === "/api/me" && method === "GET") {
        return user ? json({ email: user.email, name: user.display_name, subject: user.subject, isAdmin }) : json({ error: "Sign in required" }, 401);
      }
      if (path === "/admin" || path.startsWith("/api/admin/")) {
        if (!user) return json({ error: "Sign in required" }, 401);
        if (!isAdmin) return json({ error: "Administrator access required" }, 403);
        if (path === "/admin" && method === "GET") return adminPanel(env);
        if (path === "/api/admin/access" && method === "POST") return updateAccess(request, env, user, allowedAdmins);
      }
      return json({ error: "Not found" }, 404);
    },
  };
}

export default createWorker();
