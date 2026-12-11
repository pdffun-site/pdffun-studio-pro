import { createHash } from "node:crypto";
import { build } from "esbuild";
import { cp, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { runInNewContext } from "node:vm";

const dist = resolve("dist");
const vendor = resolve(dist, "vendor");
const pdf = "node_modules/pdfjs-dist";
const ocr = "node_modules/tesseract.js";
const privateBuild = process.argv.includes("--private");
const identityBuild = process.argv.includes("--identity");
const origin = "https://pdffun.link";
const adPublisher = privateBuild ? "" : process.env.ADSENSE_PUBLISHER_ID || "";
if (adPublisher && !/^pub-\d{16}$/.test(adPublisher)) {
  throw Error("ADSENSE_PUBLISHER_ID must be a Google publisher ID (pub- plus 16 digits).");
}

await rm(dist, { recursive: true, force: true });
await mkdir(vendor, { recursive: true });
const rootFiles = (await readdir(".")).filter(file =>
  (/\.(html|js|css|png|svg)$/.test(file) && !file.includes(".config.")) ||
  ["manifest.json", "_headers"].includes(file)
);
await Promise.all(rootFiles.map(file => cp(file, resolve(dist, file))));
await build({
  entryPoints: ["scripts/vendor.mjs"],
  outfile: resolve(vendor, "libraries.js"),
  bundle: true,
  minify: true,
  legalComments: "linked",
});

const vendorFiles = [
  ...["pdf.min.mjs", "pdf.worker.min.mjs"].map(file => [`${pdf}/legacy/build/${file}`, `pdfjs/${file}`]),
  ...["cmaps", "standard_fonts", "wasm", "iccs", "LICENSE"].map(file => [`${pdf}/${file}`, `pdfjs/${file}`]),
  ...["tesseract.min.js", "worker.min.js", "tesseract.min.js.LICENSE.txt", "worker.min.js.LICENSE.txt"].map(file => [`${ocr}/dist/${file}`, `ocr/${file}`]),
  ...["lstm", "simd-lstm", "relaxedsimd-lstm"].map(file => [
    `node_modules/tesseract.js-core/tesseract-core-${file}.wasm.js`, `ocr/core/tesseract-core-${file}.wasm.js`,
  ]),
  ...["eng", "spa", "fra", "deu", "ara", "urd"].map(language => [
    `node_modules/@tesseract.js-data/${language}/4.0.0_best_int/${language}.traineddata.gz`, `ocr/lang/${language}.traineddata.gz`,
  ]),
  ["node_modules/tesseract.js-core/LICENSE", "ocr/core/LICENSE"],
  ["node_modules/pptxgenjs/dist/pptxgen.bundle.js", "pptxgen.js"],
  ["node_modules/pptxgenjs/LICENSE", "pptxgen.LICENSE"],
];
await Promise.all(vendorFiles.map(([source, target]) => cp(source, resolve(vendor, target), { recursive: true })));

const browser = { window: {}, document: {} };
runInNewContext(await readFile("pdffun-engine.js", "utf8"), browser);
const tools = browser.window.PDFFun.TOOLS;
const escapeHTML = value => value.replace(/[&<>"']/g, char => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[char]);
const toolLinks = selected => selected.map(tool =>
  `<li><a href="/tool-${tool.id}">${escapeHTML(tool.name)}</a><p>${escapeHTML(tool.desc)}</p></li>`
).join("\n");

const collections = {
  "organize-pdf": ["organize"],
  "convert-pdf": ["convert-from", "convert-to"],
  "compress-ocr": ["optimize"],
  "ai-pdf-tools": ["ai"],
  "generator-tools": ["generators"],
};
for (const [route, categories] of Object.entries(collections)) {
  const page = await readFile(`${route}.html`, "utf8");
  await writeFile(resolve(dist, `${route}.html`), page.replace("<!-- tools -->",
    () => toolLinks(tools.filter(tool => categories.includes(tool.cat)))));
}
const directory = await readFile("tools.html", "utf8");
await writeFile(resolve(dist, "tools.html"), directory.replace(/<ul>[\s\S]*?<\/ul>/,
  () => `<ul class="directory-list">${toolLinks(tools)}</ul>`));

const template = await readFile("tool-merge-pdf.html", "utf8");
for (const tool of tools) {
  const related = tools.filter(candidate => candidate.cat === tool.cat && candidate.id !== tool.id).slice(0, 5);
  const page = template
    .replaceAll("merge-pdf", tool.id)
    .replaceAll("Merge PDF", () => escapeHTML(tool.name))
    .replaceAll("Combine multiple PDF documents into a single organized file in seconds.", () => escapeHTML(tool.desc))
    .replace("Free to use. Processing depends on your device and file size. Translation is not offered.",
      "Free to use. Processing depends on your device and file size.")
    .replace(/<ul>[\s\S]*?<\/ul>/, () => `<ul class="directory-list">${toolLinks(related)}</ul>`);
  await writeFile(resolve(dist, `tool-${tool.id}.html`), page);
}

const pages = (await readdir(dist)).filter(file => file.endsWith(".html"));
const policy = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; worker-src 'self' blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'";
await Promise.all(pages.map(async file => {
  const path = resolve(dist, file);
  let html = await readFile(path, "utf8");
  if (!identityBuild && file === "studio.html") {
    html = html.replace(/\s*<section id="studioAccount"[\s\S]*?<\/section>/, "");
  }
  const metadata = `<meta http-equiv="Content-Security-Policy" content="${policy}">` +
    (privateBuild ? '<meta name="robots" content="noindex,nofollow">' : '') +
    (identityBuild && file === "studio.html" ? '<meta name="pdffun-identity" content="enabled">' : '');
  html = html.replace(/<head>/i, `<head>${metadata}`);
  if (!html.includes('/locale.js') && html.includes('/v6-ui.js')) {
    html = html.replace(/<script[^>]*src="\/v6-ui.js"/, match => `<script defer src="/locale.js"></script>${match}`);
  }
  await writeFile(path, html);
}));
const publicPages = pages.filter(file => !["404.html", "studio.html"].includes(file));
const routes = publicPages.map(file => file === "index.html" ? "/" : `/${file.slice(0, -5)}`).sort();
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${routes.map(route => `<url><loc>${origin}${route}</loc></url>`).join("\n")}\n</urlset>\n`;
await writeFile(resolve(dist, "sitemap.xml"), sitemap);
await writeFile(resolve(dist, "robots.txt"), privateBuild ? "User-agent: *\nDisallow: /\n" :
  `User-agent: *\nAllow: /\nSitemap: ${origin}/sitemap.xml\n`);
if (adPublisher) {
  await writeFile(resolve(dist, "ads.txt"), `google.com, ${adPublisher}, DIRECT, f08c47fec0942fa0\n`);
}
const stamp = createHash("sha256");
for (const name of [...rootFiles, "package-lock.json", "scripts/build.mjs", "scripts/vendor.mjs"].sort()) {
  stamp.update(await readFile(name));
}
stamp.update(JSON.stringify({ privateBuild, identityBuild }));
const serviceWorker = await readFile("sw.js", "utf8");
await writeFile(resolve(dist, "sw.js"), serviceWorker.replace("__BUILD_HASH__", stamp.digest("hex").slice(0, 16)));
console.log(`Built ${pages.length} HTML pages and ${tools.length} tools into dist/.`);
