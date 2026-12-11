import assert from "node:assert/strict";
import { test } from "node:test";
import { generateKeyPair, SignJWT } from "jose";
import { createStagingWorker, verifyAccessJWT } from "../server/staging-worker.mjs";

const origin = "https://stage.example.invalid";
const issuer = "https://pdffun-fixture.cloudflareaccess.com";
const audience = "a".repeat(64);
const env = { PUBLIC_ORIGIN: origin, CF_ACCESS_ISSUER: issuer, CF_ACCESS_AUDIENCE: audience };
const { privateKey, publicKey } = await generateKeyPair("RS256");
const untrusted = await generateKeyPair("RS256");
const assertion = (overrides = {}) => new SignJWT({})
  .setProtectedHeader({ alg: "RS256" })
  .setIssuer(overrides.issuer ?? issuer)
  .setAudience(overrides.audience ?? audience)
  .setIssuedAt()
  .setExpirationTime(overrides.expiration ?? "5m")
  .sign(overrides.key ?? privateKey);

function fixture() {
  const forwarded = [];
  return {
    forwarded,
    worker: createStagingWorker({
      app: { fetch(request) { forwarded.push(request); return new Response("App"); } },
      verify: (token, expectedIssuer, expectedAudience) => verifyAccessJWT(token, expectedIssuer, expectedAudience, publicKey),
    }),
  };
}

test("staging denies an unconfigured or wrong hostname and gates documents, assets, callbacks, and APIs", async () => {
  const { worker, forwarded } = fixture();
  for (const path of ["/", "/admin", "/logo.svg", "/api/me", "/auth/callback"]) {
    const response = await worker.fetch(new Request(origin + path), env);
    assert.equal(response.status, 401);
    assert.equal(response.headers.get("Cache-Control"), "no-store");
  }
  assert.equal((await worker.fetch(new Request(origin), { ...env, CF_ACCESS_AUDIENCE: "" })).status, 503);
  assert.equal((await worker.fetch(new Request("https://other.example.invalid"), env)).status, 503);
  assert.equal(forwarded.length, 0);
});

test("staging rejects untrusted, expired, wrong-issuer, and wrong-audience Access assertions", async () => {
  const { worker, forwarded } = fixture();
  for (const token of [
    "invalid",
    await assertion({ key: untrusted.privateKey }),
    await assertion({ issuer: "https://other.cloudflareaccess.com" }),
    await assertion({ audience: "b".repeat(64) }),
    await assertion({ expiration: Math.floor(Date.now() / 1000) - 60 }),
  ]) {
    const response = await worker.fetch(new Request(origin, { headers: { "Cf-Access-Jwt-Assertion": token } }), env);
    assert.equal(response.status, 401);
  }
  assert.equal(forwarded.length, 0);
});

test("staging forwards a valid Access request without forwarding Access credentials", async () => {
  const { worker, forwarded } = fixture();
  const headers = {
    "Cf-Access-Jwt-Assertion": await assertion(),
    "Cf-Access-Authenticated-User-Email": "fixture@example.invalid",
    "Cf-Access-Client-Secret": "fixture-service-secret",
    Cookie: "pdffun=test; CF_Authorization=fixture-edge-token; CF_AppSession=fixture-session",
  };
  const response = await worker.fetch(new Request(origin + "/api/me", { headers }), env);
  assert.equal(response.status, 200);
  assert.equal(forwarded[0].headers.get("cf-access-jwt-assertion"), null);
  assert.equal(forwarded[0].headers.get("cf-access-authenticated-user-email"), null);
  assert.equal(forwarded[0].headers.get("cf-access-client-secret"), null);
  assert.equal(forwarded[0].headers.get("cookie"), "pdffun=test");
});
