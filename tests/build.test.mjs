import assert from "node:assert/strict";
import { readFile, readdir, stat } from "node:fs/promises";
import { test } from "node:test";
import { runInNewContext } from "node:vm";

const repo = { window: {}, document: { addEventListener() {} } };
for (const file of ["pdffun-engine.js", "pdffun-extra.js", "pdffun-advanced.js", "pdffun-print.js", "pdffun-workflows.js", "pdffun-publishing.js", "hybrid.js"]) {
  runInNewContext(await readFile(file, "utf8"), repo);
}
const tools = repo.window.PDFFun.TOOLS;
const files = (await readdir("dist")).filter(file => file.endsWith(".html"));
const htmlPages = await Promise.all(files.map(async path => [path, await readFile(`dist/${path}`, "utf8")]));

test("every tool has a unique ID, route, an implementation and a dedicated vector icon", async () => {
  assert.equal(tools.length, 101);
  assert.equal(new Set(tools.map(tool => tool.id)).size, tools.length);
  assert.equal(new Set(tools.map(tool => tool.name)).size, tools.length);
  const nativeHandlers = await readFile("pdffun-app.js", "utf8");
  const fallback = repo.window.hybridIcon("_unknown");
  for (const tool of tools) {
    assert.ok(await stat(`dist/tool-${tool.id}.html`));
    assert.ok(repo.window.PDFFunPublishing.handlers[tool.id] || repo.window.PDFFunWorkflows.handlers[tool.id] || repo.window.PDFFunPrint.handlers[tool.id] || repo.window.PDFFunAdvanced.handlers[tool.id] || repo.window.PDFFunExtra.handlers[tool.id] || nativeHandlers.includes(`case "${tool.id}"`));
    assert.notEqual(repo.window.hybridIcon(tool.id), fallback, tool.id);
  }
});

test("built HTML has no missing local references or unknown tool links", async () => {
  const origin = "https://local.test";
  const ids = new Set(tools.map(tool => tool.id));
  for (const [file, html] of htmlPages) {
    const page = new URL(file === "index.html" ? "/" : file, origin);
    for (const match of html.matchAll(/(?:href|src)="([^"]+)"/gi)) {
      const url = new URL(match[1], page);
      if (url.origin !== origin) continue;
      const tool = url.searchParams.get("tool");
      if (tool) assert.ok(ids.has(tool), `${file} links unknown tool ${tool}`);
      const path = url.pathname === "/" ? "index.html" : url.pathname.slice(1);
      const asset = /\.[a-z]+$/i.test(path) ? path : `${path}.html`;
      assert.ok(await stat(`dist/${asset}`), `${file} refers to ${asset}`);
    }
  }
});

test("all catalog tools are in the sitemap and have self-consistent canonicals", async () => {
  const sitemap = await readFile("dist/sitemap.xml", "utf8");
  for (const { id } of tools) {
    const url = `https://pdffun.link/tool-${id}`;
    assert.ok(sitemap.includes(`<loc>${url}</loc>`), id);
    const html = await readFile(`dist/tool-${id}.html`, "utf8");
    assert.ok(html.includes(`href="${url}" rel="canonical"`), id);
  }
  assert.ok(!sitemap.includes("/studio</loc>"));
});

test("HTML enforces same-origin scripts and avoids inline event handlers", () => {
  for (const [file, html] of htmlPages) {
    assert.ok(html.includes("script-src 'self' 'wasm-unsafe-eval'"), file);
    assert.doesNotMatch(html, /\son(click|load|input|submit|change|keydown)=/i, file);
    assert.doesNotMatch(html, /<script[^>]*\ssrc="https?:/i, file);
  }
});

test("PWA has all required icons and a revisioned cache", async () => {
  const manifest = JSON.parse(await readFile("dist/manifest.json", "utf8"));
  assert.equal(manifest.display, "standalone");
  for (const icon of manifest.icons) assert.ok(await stat(`dist${icon.src}`));
  const sw = await readFile("dist/sw.js", "utf8");
  assert.match(sw, /pdffun-pro-[a-f0-9]{16}/);
});
