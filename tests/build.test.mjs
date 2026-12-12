import assert from "node:assert/strict";
import { readFile, readdir, stat } from "node:fs/promises";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { renderSeo, renderSitemap, robotsPolicy } from "../scripts/seo.mjs";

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

test("the sitemap matches indexable canonicals and every tool describes a free web application", async () => {
  const sitemap = await readFile("dist/sitemap.xml", "utf8");
  const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1]);
  const canonicals = [];
  const labels = new Map(tools.map(tool => [`tool-${tool.id}.html`, tool.name]));

  for (const [file, html] of htmlPages) {
    if (["studio.html", "404.html"].includes(file)) {
      assert.match(html, /name="robots" content="noindex,nofollow"/);
      assert.doesNotMatch(html, /rel="canonical"|application\/ld\+json/);
      continue;
    }
    const url = file === "index.html" ? "https://pdffun.link/" : `https://pdffun.link/${file.slice(0, -5)}`;
    canonicals.push(url);
    assert.deepEqual([...html.matchAll(/<link href="([^"]+)" rel="canonical">/g)].map(match => match[1]), [url]);
    assert.ok(html.includes(`property="og:url" content="${url}"`));
    assert.equal([...html.matchAll(/property="og:title"/g)].length, 1);
    const data = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]+?)<\/script>/)[1]);
    if (labels.has(file)) {
      const app = data["@graph"].find(node => node["@type"] === "WebApplication");
      assert.equal(app.name, labels.get(file));
      assert.equal(app.url, url);
      assert.equal(app.isAccessibleForFree, true);
      assert.equal(app.offers.price, 0);
      const crumbs = data["@graph"].find(node => node["@type"] === "BreadcrumbList");
      assert.deepEqual(crumbs.itemListElement.map(item => item.item), ["https://pdffun.link/", "https://pdffun.link/tools", url]);
    }
  }
  assert.equal(urls.length, 109);
  assert.deepEqual(urls, canonicals.sort());
});

test("private metadata removes public discovery tags and emits one noindex directive", () => {
  for (const [file, html] of htmlPages) {
    const output = renderSeo(html, file, { privateBuild: true });
    assert.equal(output.canonical, undefined);
    assert.equal([...output.html.matchAll(/name="robots"/g)].length, 1);
    assert.match(output.html, /name="robots" content="noindex,nofollow"/);
    assert.doesNotMatch(output.html, /rel="canonical"|property="og:|name="twitter:|application\/ld\+json/);
  }
  assert.equal(robotsPolicy(true), "User-agent: *\nDisallow: /\n");
});

test("the SEO build rejects missing and duplicate page metadata", () => {
  assert.throws(() => renderSeo("<head><title>Sample</title></head>", "sample.html", {}), /needs a title and description/);
  const first = { title: "First", description: "Sample", canonical: "https://example.test/first" };
  assert.throws(() => renderSitemap([first, { ...first, title: "Second", canonical: "https://example.test/second" }]), /Duplicate SEO description/);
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

test("Android launcher metadata uses valid icons and real in-scope shortcuts", async () => {
  const manifest = JSON.parse(await readFile("dist/manifest.json", "utf8"));
  const origin = "https://local.test";
  assert.equal(manifest.id, "/");
  assert.equal(manifest.start_url, "/");
  assert.equal(manifest.scope, "/");
  assert.ok(manifest.icons.some(icon => icon.sizes === "512x512" && icon.purpose === "maskable"));
  for (const icon of [...manifest.icons, ...manifest.shortcuts.flatMap(shortcut => shortcut.icons)]) {
    const image = await readFile(`dist${icon.src}`);
    assert.deepEqual(image.subarray(0, 8), Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    assert.equal(`${image.readUInt32BE(16)}x${image.readUInt32BE(20)}`, icon.sizes);
  }
  assert.deepEqual(manifest.shortcuts.map(shortcut => shortcut.url), ["/?tool=merge-pdf", "/studio", "/tools"]);
  for (const shortcut of manifest.shortcuts) {
    const url = new URL(shortcut.url, origin);
    assert.equal(url.origin, origin);
    assert.ok(url.pathname.startsWith(manifest.scope));
    assert.ok(await stat("dist/" + (url.pathname.slice(1) || "index") + ".html"));
    if (url.searchParams.has("tool")) assert.ok(tools.some(tool => tool.id === url.searchParams.get("tool")));
  }
});

test("public social previews describe the actual PNG dimensions", async () => {
  const image = await readFile("dist/icon-512.png");
  const home = await readFile("dist/index.html", "utf8");
  for (const [field, value] of [
    ["type", "image/png"], ["width", image.readUInt32BE(16)], ["height", image.readUInt32BE(20)],
  ]) {
    assert.ok(home.includes(`property="og:image:${field}" content="${value}"`));
  }
});
