import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { test } from "node:test";
import { createPasswordStagingWorker } from "../server/password-staging-worker.mjs";

const origin = "https://pdf-stage.private-fixture.workers.dev";
const token = randomBytes(32).toString("base64url");
const env = { PUBLIC_ORIGIN: origin, STAGING_GATE_SHA256: createHash("sha256").update(token).digest("hex") };
const auth = value => "Basic " + btoa("pdffun-staging:" + value);

function fixture() {
  const calls = [];
  const worker = createPasswordStagingWorker({
    app: {
      async fetch(request, bindings) {
        calls.push({ request, bindings });
        const headers = new Headers({ Location: "/studio", "Cache-Control": "public, max-age=500" });
        headers.append("Set-Cookie", "login=; Max-Age=0");
        headers.append("Set-Cookie", "session=fixture");
        return new Response("fixture", { status: 303, headers });
      },
    },
  });
  return { worker, calls };
}

test("password staging fails closed with no secret or on any other host", async () => {
  const { worker, calls } = fixture();
  assert.equal((await worker.fetch(new Request(origin), { PUBLIC_ORIGIN: origin })).status, 503);
  assert.equal((await worker.fetch(new Request("https://pdffun.link"), {
    ...env, PUBLIC_ORIGIN: "https://pdffun.link",
  })).status, 503);
  assert.equal((await worker.fetch(new Request("https://another.private-fixture.workers.dev"), env)).status, 503);
  assert.equal(calls.length, 0);
});

test("password staging challenges pages, assets, APIs, and callbacks before serving them", async () => {
  const { worker, calls } = fixture();
  for (const path of ["/", "/studio", "/tool-merge-pdf", "/vendor/libraries.js", "/api/me", "/admin", "/auth/callback"]) {
    for (const method of ["GET", "HEAD"]) {
      const response = await worker.fetch(new Request(origin + path, { method }), env);
      assert.equal(response.status, 401);
      assert.match(response.headers.get("WWW-Authenticate"), /^Basic /);
      assert.equal(response.headers.get("Cache-Control"), "private, no-store");
    }
  }
  for (const Authorization of ["Bearer nope", "Basic %%%", auth(randomBytes(32).toString("base64url"))]) {
    const response = await worker.fetch(new Request(origin, { headers: { Authorization } }), env);
    assert.equal(response.status, 401);
  }
  assert.equal(calls.length, 0);
});

test("valid staging credentials preserve OAuth responses, strip Authorization, and force analytics off", async () => {
  const { worker, calls } = fixture();
  const response = await worker.fetch(new Request(origin + "/auth/callback?state=fixture", {
    headers: { Authorization: auth(token), Cookie: "login=fixture" },
  }), { ...env, USAGE_ANALYTICS_ENABLED: "true" });
  assert.equal(response.status, 303);
  assert.equal(response.headers.get("Location"), "/studio");
  assert.deepEqual(response.headers.getSetCookie(), ["login=; Max-Age=0", "session=fixture"]);
  assert.equal(response.headers.get("Cache-Control"), "private, no-store");
  assert.equal(response.headers.get("CDN-Cache-Control"), "no-store");
  assert.equal(response.headers.get("X-Robots-Tag"), "noindex, nofollow");
  assert.equal(calls[0].request.headers.get("Authorization"), null);
  assert.equal(calls[0].request.headers.get("Cookie"), "login=fixture");
  assert.equal(calls[0].bindings.USAGE_ANALYTICS_ENABLED, "false");
});

test("password staging blocks service worker registration and installation scripts", async () => {
  const { worker, calls } = fixture();
  for (const [path, headers] of [
    ["/sw.js", {}], ["/%73w.js", {}], ["/install-app.js", {}], ["/other.js", { "Service-Worker": "script" }],
  ]) {
    const response = await worker.fetch(new Request(origin + path, {
      headers: { Authorization: auth(token), ...headers },
    }), env);
    assert.equal(response.status, 404);
  }
  assert.equal(calls.length, 0);
});
