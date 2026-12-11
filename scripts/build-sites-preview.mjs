import { execFileSync } from "node:child_process";
import { cp, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { build } from "esbuild";

const [projectId] = process.argv.slice(2);
if (!/^appgprj_[a-z0-9]+$/.test(projectId || "")) {
  throw Error("Pass the owner-only preview Site project ID.");
}

const artifact = resolve(".sites-preview");
execFileSync(process.execPath, ["scripts/build.mjs", "--private", "--identity"], { stdio: "inherit" });
await rm(artifact, { force: true, recursive: true });
for (const dir of [".openai", "dist/server", "drizzle"]) {
  await mkdir(resolve(artifact, dir), { recursive: true });
}
const writeJSON = (file, data) => writeFile(resolve(artifact, file), JSON.stringify(data, null, 2) + "\n");
const manifest = { project_id: projectId, d1: "DB" };
await writeJSON(".openai/hosting.json", manifest);
await mkdir(resolve(artifact, "dist/.openai"));
await writeJSON("dist/.openai/hosting.json", manifest);
await cp("dist", resolve(artifact, "dist/client"), { recursive: true });

const migrations = (await readdir("server/migrations")).filter(file => file.endsWith(".sql")).sort();
for (const file of migrations) {
  const migration = await readFile(resolve("server/migrations", file), "utf8");
  const sql = migration.trim().replace(/;\n(?=\n?\s*(?:CREATE|ALTER|INSERT|UPDATE|DELETE)\b)/g, ";\n--> statement-breakpoint\n") + "\n";
  await writeFile(resolve(artifact, "drizzle", file), sql);
}
await cp(resolve(artifact, "drizzle"), resolve(artifact, "dist/server/drizzle"), { recursive: true });

await build({
  entryPoints: ["server/worker.mjs"],
  outfile: resolve(artifact, "dist/server/index.js"),
  platform: "browser",
  format: "esm",
  bundle: true,
  legalComments: "inline",
});
await writeJSON("dist/server/wrangler.json", {
  name: "pdffun-private-preview",
  main: "index.js",
  compatibility_date: "2026-11-01",
  assets: { directory: "../client", binding: "ASSETS", run_worker_first: true },
});
console.log(`Built a private Worker preview package in ${artifact}`);
