import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readdir, readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { build } from "esbuild";

const MiB = 1024 * 1024;

const reuse = process.argv.includes("--reuse-dist");
if (!reuse) {
  execFileSync(process.execPath, ["scripts/build.mjs", "--private", "--identity"], {
    stdio: "inherit",
    env: { ...process.env, ADSENSE_PUBLISHER_ID: "pub-0000000000000000" },
  });
}

const assets = (await readdir("dist", { recursive: true, withFileTypes: true }))
  .filter(entry => entry.isFile());
assert.ok(assets.length > 0 && assets.length <= 20_000, "Free-plan static asset count");
assert.equal(await readFile("dist/robots.txt", "utf8"), "User-agent: *\nDisallow: /\n");
assert.match(await readFile("dist/index.html", "utf8"), /name="robots" content="noindex,nofollow"/);
for (const filename of ["ads.txt", "sitemap.xml"]) {
  await assert.rejects(stat(join("dist", filename)), { code: "ENOENT" });
}

assert.match(await readFile("dist/studio.html", "utf8"), /name="pdffun-identity" content="enabled"/);
const catalog = JSON.parse(await readFile("dist/usage-catalog.json", "utf8"));
assert.equal(new Map(catalog).size, 101);
const sizes = await Promise.all(assets.map(async entry => ({
  name: entry.name,
  bytes: (await stat(join(entry.parentPath, entry.name))).size,
})));
const largest = sizes.reduce((max, entry) => entry.bytes > max.bytes ? entry : max);
assert.ok(largest.bytes <= 25 * MiB, `Free-plan static asset size for ${largest.name}`);

const config = await readFile("server/wrangler.staging.example.toml", "utf8");
for (const required of [
  'main = "staging-worker.mjs"',
  "workers_dev = false",
  "preview_urls = false",
  "run_worker_first = true",
  'USAGE_ANALYTICS_ENABLED = "false"',
]) assert.ok(config.split(/\r?\n/).includes(required), `Missing staging restriction: ${required}`);
assert.doesNotMatch(config, /^\s*(routes?|custom_domain)\s*=/m);
const migrations = (await readdir("server/migrations")).filter(file => file.endsWith(".sql")).sort();
assert.deepEqual(migrations, ["0001_identity.sql", "0002_usage.sql"]);

async function bundleWorker(entry) {
  const result = await build({
    entryPoints: [entry],
    write: false,
    platform: "browser",
    format: "esm",
    bundle: true,
    legalComments: "inline",
  });
  assert.equal(result.outputFiles.length, 1);
  const bundle = result.outputFiles[0].contents;
  const compressed = gzipSync(bundle).length;
  assert.ok(compressed <= 3 * MiB, "Free-plan Worker compressed bundle size");
  const module = await import("data:text/javascript;base64," + Buffer.from(bundle).toString("base64"));
  return { module, compressed };
}

const { module: accessModule, compressed } = await bundleWorker("server/staging-worker.mjs");
const { default: staging, createStagingWorker } = accessModule;

const origin = "https://staging.example.invalid";
const env = {
  PUBLIC_ORIGIN: origin,
  DB: {},
  CF_ACCESS_ISSUER: "https://pdffun-fixture.cloudflareaccess.com",
  CF_ACCESS_AUDIENCE: "a".repeat(64),
  GOOGLE_CLIENT_ID: "fixture-client",
  GOOGLE_CLIENT_SECRET: "fixture-secret",
};
for (const path of ["/", "/logo.svg", "/api/usage", "/auth/callback", "/admin"]) {
  assert.equal((await staging.fetch(new Request(origin + path), env)).status, 401);
}
// Inject only the verification function for the offline smoke test. The actual
// signed-token checks are covered by tests/staging-access.test.mjs.
const worker = createStagingWorker({ verify: async () => {} });
const request = path => worker.fetch(new Request(origin + path, {
  headers: { "Cf-Access-Jwt-Assertion": "fixture" },
}), env);
const usage = await request("/api/usage");
assert.equal(usage.status, 200);
assert.deepEqual(await usage.json(), { enabled: false });
assert.equal(usage.headers.get("Cache-Control"), "no-store");
const admin = await request("/admin");
assert.equal(admin.status, 401);
assert.match(await admin.text(), /Sign in required/);

const passwordConfig = await readFile("server/wrangler.cardfree.example.toml", "utf8");
for (const required of [
  'main = "password-staging-worker.mjs"',
  "workers_dev = true",
  "preview_urls = false",
  "run_worker_first = true",
  'USAGE_ANALYTICS_ENABLED = "false"',
]) assert.ok(passwordConfig.split(/\r?\n/).includes(required), `Missing staging restriction: ${required}`);
assert.doesNotMatch(passwordConfig, /^\s*(routes?|custom_domain|STAGING_GATE_SHA256)\s*=/m);

const passwordBuild = await bundleWorker("server/password-staging-worker.mjs");
const passwordWorker = passwordBuild.module.default;
const passwordOrigin = "https://pdffun-fixture.test-staging.workers.dev";
const password = "fixture-unused".padEnd(43, "0");
const passwordEnv = {
  ...env,
  PUBLIC_ORIGIN: passwordOrigin,
  STAGING_GATE_SHA256: createHash("sha256").update(password).digest("hex"),
  USAGE_ANALYTICS_ENABLED: "true",
};
const passwordRequest = (path, headers) =>
  passwordWorker.fetch(new Request(passwordOrigin + path, { headers }), passwordEnv);
for (const path of ["/", "/vendor/libraries.js", "/api/usage", "/auth/callback", "/admin"]) {
  assert.equal((await passwordRequest(path)).status, 401);
}
const auth = { Authorization: "Basic " + btoa("pdffun-staging:" + password) };
const passwordUsage = await passwordRequest("/api/usage", auth);
assert.deepEqual(await passwordUsage.json(), { enabled: false });
assert.equal(passwordUsage.headers.get("Cache-Control"), "private, no-store");
assert.equal((await passwordRequest("/sw.js", auth)).status, 404);
const protectedAdmin = await passwordRequest("/admin", auth);
assert.equal(protectedAdmin.status, 401);
assert.match(await protectedAdmin.text(), /Sign in required/);

console.log(JSON.stringify({
  assets: assets.length,
  largestAsset: largest,
  workerGzipBytes: compressed,
  passwordWorkerGzipBytes: passwordBuild.compressed,
  migrationFiles: migrations,
}));
console.log("Private Worker build checks passed without network requests, credentials, or deployment.");
