import { expect, test as base } from "@playwright/test";
import { createHash, randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:https";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { extname, join, resolve, sep } from "node:path";
import { generateKeyPair, SignJWT } from "jose";
import { createWorker, verifyGoogle } from "../../server/worker.mjs";
import { createTestDatabase } from "../helpers/d1-fixture.mjs";


const google = "https://accounts.google.com";
const audience = "test.apps.googleusercontent.com";
const root = resolve("dist");
const types = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript",
  ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json",
};

async function asset(request) {
  const { pathname } = new URL(request.url);
  const name = pathname === "/" ? "/index.html" : pathname + (extname(pathname) ? "" : ".html");
  const filename = resolve(root, "." + name);
  if (!filename.startsWith(root + sep)) return new Response(null, { status: 404 });
  try {
    return new Response(await readFile(filename), { headers: { "Content-Type": types[extname(filename)] || "application/octet-stream" } });
  } catch {
    return new Response(null, { status: 404 });
  }
}

const test = base.extend({
  sandbox: async ({}, use) => {
    const db = createTestDatabase();
    const keys = await generateKeyPair("RS256");
    const pending = new Map();
    let profile;
    const env = {
      GOOGLE_CLIENT_ID: audience, GOOGLE_CLIENT_SECRET: "test-only-secret",
      ADMIN_GOOGLE_SUBJECTS: "admin-123", USAGE_ANALYTICS_ENABLED: "true", DB: db.binding, ASSETS: { fetch: asset },
    };
    const worker = createWorker({
      async exchange(url, request) {
        expect(url).toBe("https://oauth2.googleapis.com/token");
        expect(request.redirect).toBe("manual");
        const form = new URLSearchParams(request.body);
        const code = form.get("code");
        const grant = pending.get(code);
        pending.delete(code);
        const verifier = form.get("code_verifier") || "";
        if (!grant || grant.challenge !== createHash("sha256").update(verifier).digest("base64url")) {
          return Response.json({ error: "invalid_grant" }, { status: 400 });
        }
        expect(form.get("redirect_uri")).toBe(env.PUBLIC_ORIGIN + "/auth/callback");
        const idToken = await new SignJWT({ nonce: grant.nonce, email_verified: true, email: grant.email, name: grant.name })
          .setProtectedHeader({ alg: "RS256" }).setIssuer(google).setAudience(audience)
          .setSubject(grant.subject).setIssuedAt().setExpirationTime("5m").sign(keys.privateKey);
        return Response.json({ id_token: idToken });
      },
      verify: (token, client, nonce) => verifyGoogle(token, client, nonce, keys.publicKey),
    });

    const dir = await mkdtemp(join(tmpdir(), "pdffun-identity-"));
    const keyPath = join(dir, "key.pem");
    const certPath = join(dir, "cert.pem");
    let server;
    try {
      execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-keyout", keyPath,
        "-out", certPath, "-days", "1", "-nodes", "-subj", "/CN=127.0.0.1", "-addext", "subjectAltName=IP:127.0.0.1"], { stdio: "ignore" });
      server = createServer({ key: await readFile(keyPath), cert: await readFile(certPath) }, async (incoming, outgoing) => {
        try {
          const method = incoming.method;
          const body = [];
          for await (const chunk of incoming) body.push(chunk);
          const request = new Request(env.PUBLIC_ORIGIN + incoming.url, {
            method, headers: new Headers(incoming.headers),
            body: ["GET", "HEAD"].includes(method) ? undefined : Buffer.concat(body),
          });
          const url = new URL(request.url);
          if (url.pathname === "/__test/consent") {
            if (!profile) throw Error("Missing fixture profile");
            const callback = new URL(url.searchParams.get("redirect_uri"));
            expect(callback.href).toBe(env.PUBLIC_ORIGIN + "/auth/callback");
            expect(url.searchParams.get("code_challenge_method")).toBe("S256");
            const code = randomUUID();
            pending.set(code, { ...profile, nonce: url.searchParams.get("nonce"), challenge: url.searchParams.get("code_challenge") });
            callback.search = new URLSearchParams({ state: url.searchParams.get("state"), code }).toString();
            outgoing.writeHead(303, { Location: callback.href }).end();
            return;
          }
          const response = await worker.fetch(request, env);
          for (const [name, value] of response.headers) {
            if (name === "set-cookie") continue;
            if (name === "location" && value.startsWith(google)) {
              const destination = new URL(value);
              expect(destination.origin + destination.pathname).toBe(google + "/o/oauth2/v2/auth");
              outgoing.setHeader(name, "/__test/consent" + destination.search);
            } else {
              outgoing.setHeader(name, value);
            }
          }
          const cookies = response.headers.getSetCookie();
          if (cookies.length) outgoing.setHeader("Set-Cookie", cookies);
          outgoing.writeHead(response.status).end(Buffer.from(await response.arrayBuffer()));
        } catch {
          outgoing.writeHead(500).end("Test Worker failed");
        }
      }).listen(0, "127.0.0.1");
      await once(server, "listening");
      env.PUBLIC_ORIGIN = `https://127.0.0.1:${server.address().port}`;
      await use({
        origin: env.PUBLIC_ORIGIN,
        async login(page, identity) {
          profile = identity;
          await page.goto(env.PUBLIC_ORIGIN + "/studio");
          await page.getByRole("link", { name: /Continue with Google/ }).click();
          await expect(page.locator("#studioAuthStatus")).toContainText(identity.email);
        },
        async row(sql) {
          return db.binding.prepare(sql).bind().first();
        },
      });
    } finally {
      if (server) {
        server.closeAllConnections();
        await new Promise(resolve => server.close(resolve));
      }
      await rm(dir, { recursive: true, force: true });
      db.close();
    }
  },
});

const user = { subject: "account-123", email: "member@example.test", name: "Member Example" };
const admin = { subject: "admin-123", email: "admin@example.test", name: "Admin Example" };

test("first sign-in registers one account and repeat sign-in reuses it", async ({ page, sandbox }) => {
  await sandbox.login(page, user);
  expect((await sandbox.row("SELECT COUNT(*) AS total FROM users")).total).toBe(1);
  await expect(page.locator("#studioAdmin")).toBeHidden();
  const rejected = await page.goto(sandbox.origin + "/admin");
  expect(rejected.status()).toBe(403);
  await expect(page.getByRole("heading", { name: "Administrator access required" })).toBeVisible();
  await page.goto(sandbox.origin + "/studio");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("link", { name: /Continue with Google/ })).toBeVisible();
  expect((await sandbox.row("SELECT COUNT(*) AS total FROM sessions")).total).toBe(0);
  await sandbox.login(page, { ...user, name: "Renamed Member" });
  await expect(page.locator("#studioAuthStatus")).toContainText("Renamed Member");
  expect((await sandbox.row("SELECT COUNT(*) AS total FROM users")).total).toBe(1);
});

test("Super Admin disables and reenables a member and records both actions", async ({ page, sandbox }) => {
  const unauthorized = await page.goto(sandbox.origin + "/admin");
  expect(unauthorized.status()).toBe(401);
  await expect(page.getByRole("heading", { name: "Sign in required" })).toBeVisible();
  await sandbox.login(page, user);
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("link", { name: /Continue with Google/ })).toBeVisible();
  await sandbox.login(page, admin);
  await page.getByRole("link", { name: "Super Admin" }).click();
  await expect(page.getByRole("heading", { name: "Super Admin" })).toBeVisible();
  await page.getByRole("searchbox").fill("member@example");
  await page.getByRole("button", { name: "Apply filters" }).click();
  await expect(page.getByRole("row", { name: /Admin Example/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Disable account" }).click();
  await expect(page.getByText(`disable · ${user.email}`, { exact: false })).toBeVisible();
  expect((await sandbox.row("SELECT disabled FROM users WHERE subject = 'account-123'")).disabled).toBe(1);
  await page.getByRole("button", { name: "Enable account" }).click();
  await expect(page.getByText(`enable · ${user.email}`, { exact: false })).toBeVisible();
  expect((await sandbox.row("SELECT disabled FROM users WHERE subject = 'account-123'")).disabled).toBe(0);
});

test("optional analytics distinguish guest and signed-in runs in Super Admin", async ({ page, sandbox }) => {
  const complete = async () => {
    await page.goto(sandbox.origin + "/?tool=blank-pdf");
    await page.locator("#sampleBtn").click();
    await expect(page.locator("#toolStatusText")).toHaveText(/^Ready:/);
  };
  const completeAndShare = async () => {
    const upload = page.waitForResponse(response =>
      response.url() === sandbox.origin + "/api/usage" && response.request().method() === "POST");
    await complete();
    const event = await upload;
    expect(event.status()).toBe(204);
    expect(event.request().postData()).toBe("blank-pdf");
  };

  await complete();
  expect((await sandbox.row("SELECT COUNT(*) AS n FROM guest_tool_usage")).n).toBe(0);
  await page.goto(sandbox.origin + "/studio");
  await page.getByRole("checkbox", { name: "Share completed tool counts" }).check();
  await completeAndShare();
  expect((await sandbox.row("SELECT runs FROM guest_tool_usage WHERE tool = 'blank-pdf'")).runs).toBe(1);

  await sandbox.login(page, user);
  await completeAndShare();
  expect((await sandbox.row("SELECT runs FROM member_tool_usage WHERE subject = 'account-123'")).runs).toBe(1);
  await page.goto(sandbox.origin + "/studio");
  await page.getByRole("checkbox", { name: "Share completed tool counts" }).uncheck();
  await complete();
  expect((await sandbox.row("SELECT runs FROM member_tool_usage WHERE subject = 'account-123'")).runs).toBe(1);

  await page.goto(sandbox.origin + "/studio");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("link", { name: /Continue with Google/ })).toBeVisible();
  await sandbox.login(page, admin);
  await page.getByRole("link", { name: "Super Admin" }).click();
  await expect(page.getByRole("heading", { name: "Usage analytics" })).toBeVisible();
  const tool = page.getByRole("row", { name: /Blank PDF Maker/ });
  await expect(tool.getByRole("cell").nth(1)).toHaveText("1");
  await expect(tool.getByRole("cell").nth(2)).toHaveText("1");
  const member = page.getByRole("row", { name: /Member Example/ });
  const activity = member.getByRole("cell").nth(2);
  await expect(activity.locator("summary")).toHaveText("1");
  await activity.locator("summary").click();
  await expect(activity.getByText("Blank PDF Maker · 1")).toBeVisible();
});

test("workspace identity and analytics settings follow the selected locale", async ({ page, sandbox }) => {
  await page.addInitScript(() => localStorage.setItem("pdffun-locale", "es"));
  await page.goto(sandbox.origin + "/studio?login=failed");
  await expect(page.getByRole("heading", { name: "Cuenta" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Continuar con Google" })).toBeVisible();
  await expect(page.locator("#studioAuthStatus")).toContainText("No se pudo iniciar sesión");
  await expect(page.getByRole("checkbox", { name: "Compartir el número de usos completados" })).toBeVisible();
  await page.evaluate(() => window.PDFFunLocale.change("fr"));
  await expect(page.getByRole("heading", { name: "Compte" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Continuer avec Google" })).toBeVisible();
  await expect(page.locator("#studioAuthStatus")).toContainText("La connexion avec Google a échoué");
});
