import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { PDFDocument, StandardFonts, PDFDict, PDFName } from "pdf-lib";
import JSZip from "jszip";
import { runInNewContext } from "node:vm";

const sandbox = { window: {}, document: {} };
runInNewContext(await readFile("pdffun-engine.js", "utf8"), sandbox);
const tools = sandbox.window.PDFFun.TOOLS;

async function pdfFixture() {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  for (let index = 1; index <= 3; index++) {
    pdf.addPage([480, 620]).drawText(`Source page ${index}`, { x: 50, y: 540, font });
  }
  const field = pdf.getForm().createTextField("client");
  field.setText("PDFFun");
  field.addToPage(pdf.getPage(0), { x: 50, y: 480, width: 170, height: 25 });
  pdf.setAuthor("Source Author");
  return Buffer.from(await pdf.save({ useObjectStreams: false }));
}

async function run(page, selector) {
  await page.locator(selector).click();
  await expect(page.locator("#toolStatusText")).toHaveText(/^Ready:/, { timeout: 35_000 });
  await expect(page.locator("#downloadBtn")).toBeEnabled();
  const download = page.waitForEvent("download");
  await page.locator("#downloadBtn").click();
  const file = await download;
  return { name: file.suggestedFilename(), bytes: await readFile(await file.path()) };
}

for (const tool of tools) {
  test(`${tool.name} produces an inspectable file`, async ({ page }) => {
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto(`/?tool=${tool.id}`);
    await expect(page.locator("#activeToolTitle")).toHaveText(tool.name);
    let result;
    if (tool.id === "flatten-pdf") {
      await page.locator("#primaryFileInput").setInputFiles({
        name: "form.pdf", mimeType: "application/pdf", buffer: await pdfFixture(),
      });
      result = await run(page, "#processBtn");
    } else {
      result = await run(page, "#sampleBtn");
    }
    const { name, bytes } = result;
    expect(bytes.length).toBeGreaterThan(12);
    if (name.endsWith(".pdf")) {
      const doc = await PDFDocument.load(bytes, { updateMetadata: false });
      expect(doc.getPageCount()).toBeGreaterThan(0);
      const counts = {
        "merge-pdf": 6, "split-pdf": 2, "visual-page-deleter": 2, "organize-pdf": 1, "jpg-to-pdf": 2,
        "reverse-pdf": 3, "interleave-pdfs": 6, "duplicate-pages": 4, "insert-blank-pages": 4,
        "two-up-pdf": 2, "blank-pdf": 1, "pdf-booklet": 2, "pdf-poster": 4, "remove-blank-pdf-pages": 3, "pdf-grayscale": 3, "pdf-invert-colors": 3, "rasterize-pdf": 3,
      };
      Object.assign(counts, { "expand-pdf-margins": 3, "pad-pdf-page-count": 4, "reset-pdf-form": 3,
        "overlay-pdf-letterhead": 3, "lined-paper-pdf": 1, "graph-paper-pdf": 1, "csv-to-pdf": 1, "photo-grid-pdf": 1 });
      Object.assign(counts, { "split-pdf-spreads": 6, "assemble-duplex-pdf": 6, "stamp-pdf-image": 3, "add-pdf-bookmarks": 3,
        "make-pdf-form": 1, "calendar-pdf": 1, "address-labels-pdf": 1, "highlight-pdf-text": 3 });
      Object.assign(counts, { "docx-to-pdf-text": 1, "add-pdf-note": 3, "add-pdf-contents": 4, "set-pdf-language": 3,
        "mirror-pdf-pages": 3, "searchable-pdf-ocr": 1, "remove-pdf-review-markup": 3, "pdf-print-trim-marks": 3,
        "redact-pdf-rectangle": 3 });
      if (counts[tool.id]) expect(doc.getPageCount()).toBe(counts[tool.id]);
      if (tool.id === "docx-to-pdf-text" || tool.id === "searchable-pdf-ocr" || tool.id === "redact-pdf-rectangle") {
        const data = await page.evaluate(() => window.PDFFun.withPdf(window.PDFFun.state.outputBytes, async pdf => {
          const first = await pdf.getPage(1);
          const content = await first.getTextContent();
          const { fnArray, argsArray } = await first.getOperatorList();
          const invisible = fnArray.some((op, index) => op === window.pdfjsLib.OPS.setTextRenderingMode && argsArray[index][0] === 3);
          const canvas = document.createElement("canvas");
          const vp = first.getViewport({ scale: 1 });
          canvas.width = vp.width;
          canvas.height = vp.height;
          await first.render({ canvas, viewport: vp }).promise;
          const pixel = Array.from(canvas.getContext("2d").getImageData(50, 50, 1, 1).data);
          return { text: content.items.map(item => item.str).join(" "), invisible, pixel };
        }));
        if (tool.id === "docx-to-pdf-text") expect(data.text).toContain("Second paragraph");
        if (tool.id === "searchable-pdf-ocr") {
          expect(data.text.replace(/\s+/g, " ")).toContain("LOCAL DOCUMENT OCR");
          expect(data.invisible).toBe(true);
        }
        if (tool.id === "redact-pdf-rectangle") {
          expect(data.text.trim()).toBe("");
          expect(data.pixel).toEqual([0, 0, 0, 255]);
        }
      }
      if (tool.id === "add-pdf-note" || tool.id === "remove-pdf-review-markup" || tool.id === "add-pdf-contents") {
        const annotations = doc.getPage(0).node.Annots();
        const actual = annotations.asArray().map(ref => doc.context.lookup(ref, PDFDict));
        const type = annotation => annotation.get(PDFName.of("Subtype")).decodeText();
        if (tool.id === "add-pdf-note") {
          expect(actual.map(type)).toEqual(["Text"]);
          expect(actual[0].get(PDFName.of("Contents")).decodeText()).toBe("Review this page.");
        }
        if (tool.id === "remove-pdf-review-markup") expect(actual.map(type)).toEqual(["Link"]);
        if (tool.id === "add-pdf-contents") {
          expect(actual.map(type)).toEqual(["Link", "Link"]);
          expect(actual[0].get(PDFName.of("Dest")).get(0)).toBe(doc.getPage(1).ref);
          expect(actual[1].get(PDFName.of("Dest")).get(0)).toBe(doc.getPage(2).ref);
        }
      }
      if (tool.id === "set-pdf-language") expect(doc.catalog.get(PDFName.of("Lang")).decodeText()).toBe("en-US");
      if (tool.id === "mirror-pdf-pages") {
        expect(doc.getPage(0).getSize()).toEqual({ width: 480, height: 620 });
        const text = await page.evaluate(() => window.PDFFun.extractPagesTextFromBytes(window.PDFFun.state.outputBytes));
        expect(text[0].text.trim()).toBe("");
      }
      if (tool.id === "pdf-print-trim-marks") {
        const first = doc.getPage(0);
        expect(first.getSize()).toEqual({ width: 516, height: 656 });
        expect(first.getTrimBox()).toEqual({ x: 18, y: 18, width: 480, height: 620 });
      }
      if (tool.id === "split-pdf-spreads") expect(doc.getPage(0).getSize()).toEqual({ width: 240, height: 620 });
      if (tool.id === "assemble-duplex-pdf") {
        const pages = await page.evaluate(() => window.PDFFun.extractPagesTextFromBytes(window.PDFFun.state.outputBytes));
        expect(pages.map(page => page.text.match(/Sample page (\d)/)?.[1])).toEqual(["1", "3", "2", "2", "3", "1"]);
      }
      if (tool.id === "make-pdf-form") {
        expect(doc.getForm().getFields().map(field => field.getName())).toEqual(["field_1", "field_2", "field_3"]);
        expect(doc.getForm().getCheckBox("field_3").isChecked()).toBe(false);
      }
      if (tool.id === "calendar-pdf" || tool.id === "address-labels-pdf") {
        const pages = await page.evaluate(() => window.PDFFun.extractPagesTextFromBytes(window.PDFFun.state.outputBytes));
        expect(pages[0].text).toContain(tool.id === "calendar-pdf" ? "December 2026" : "24 Maple Street");
        expect(pages[0].text).toContain(tool.id === "calendar-pdf" ? "31" : "8 Oak Avenue");
      }
      if (tool.id === "add-pdf-bookmarks") {
        const titles = await page.evaluate(() => window.PDFFun.withPdf(window.PDFFun.state.outputBytes, async pdf =>
          (await pdf.getOutline()).map(bookmark => bookmark.title)));
        expect(titles).toEqual(["Introduction", "Details"]);
      }
      if (tool.id === "stamp-pdf-image" || tool.id === "highlight-pdf-text") {
        const output = await page.evaluate(id => window.PDFFun.withPdf(window.PDFFun.state.outputBytes, async pdf => {
          const first = await pdf.getPage(1);
          const { fnArray } = await first.getOperatorList();
          const content = await first.getTextContent();
          const operation = id === "stamp-pdf-image" ? window.pdfjsLib.OPS.paintImageXObject : window.pdfjsLib.OPS.constructPath;
          return { hasOperation: fnArray.includes(operation), text: content.items.map(item => item.str).join(" ") };
        }), tool.id);
        expect(output.hasOperation).toBe(true);
        expect(output.text).toContain("Sample page 1");
      }
      if (tool.id === "expand-pdf-margins") expect(doc.getPage(0).getSize()).toEqual({ width: 528, height: 668 });
      if (tool.id === "pad-pdf-page-count") {
        expect(doc.getPage(3).getSize()).toEqual(doc.getPage(2).getSize());
        expect(doc.getPage(3).node.Contents()).toBeUndefined();
      }
      if (tool.id === "reset-pdf-form") expect(doc.getForm().getTextField("sample-note").getText()).toBeUndefined();
      if (tool.id === "csv-to-pdf") {
        const text = await page.evaluate(async () => (await window.PDFFun.extractPagesTextFromBytes(window.PDFFun.state.outputBytes))[0].text);
        expect(text).toContain("Paper, white");
        expect(text).toContain('Pencil "Fine"');
      }
      if (["graph-paper-pdf", "lined-paper-pdf", "overlay-pdf-letterhead", "photo-grid-pdf"].includes(tool.id)) {
        const metrics = await page.evaluate(() => window.PDFFun.withPdf(window.PDFFun.state.outputBytes, async result => {
          const ops = window.pdfjsLib.OPS;
          const { fnArray } = await (await result.getPage(1)).getOperatorList();
          return {
            paths: fnArray.filter(op => op === ops.constructPath).length,
            images: fnArray.filter(op => [ops.paintImageXObject, ops.paintImageXObjectRepeat, ops.paintInlineImageXObject].includes(op)).length,
          };
        }));
        if (tool.id === "graph-paper-pdf") expect(metrics.paths).toBeGreaterThan(70);
        else if (tool.id === "lined-paper-pdf") expect(metrics.paths).toBe(34);
        else expect(metrics.images).toBe(2);
      }
      if (tool.id === "edit-pdf-metadata") {
        expect(doc.getTitle()).toBe("Updated title");
        expect(doc.getAuthor()).toBe("PDFFun user");
      }
      if (tool.id === "fill-pdf-form") expect(doc.getForm().getTextField("sample-note").getText()).toBe("Updated example");
      if (tool.id === "remove-pdf-links") expect(doc.getPage(0).node.Annots().size()).toBe(0);
      if (tool.id === "pdf-poster") expect(doc.getPage(3).getWidth()).toBeCloseTo(595.28);
      if (tool.id === "pdf-booklet") expect(doc.getPage(0).getWidth()).toBeCloseTo(841.89);
      if (tool.id === "pdf-page-labels" || tool.id === "attach-pdf-files") {
        const mode = tool.id;
        const properties = await page.evaluate(id =>
          window.PDFFun.withPdf(window.PDFFun.state.outputBytes, async pdf => {
            if (id === "pdf-page-labels") return pdf.getPageLabels();
            return Promise.all(Array.from(await pdf.getAttachments(), async ([id, file]) => [
              file.filename, new TextDecoder().decode(file.content ?? await pdf.getAttachmentContent(id)),
            ]));
          }), mode);
        if (mode === "pdf-page-labels") expect(properties).toEqual(["Appendix-1", "Appendix-2", "Appendix-3"]);
        else expect(properties).toEqual([["sample.txt", "PDFFun sample attachment"]]);
      }
      if (tool.id === "rotate-pdf") expect(doc.getPage(0).getRotation().angle).toBe(90);
      if (tool.id === "crop-pdf") expect(doc.getPage(0).getCropBox().width).toBe(440);
      if (tool.id === "resize-pdf") expect(doc.getPage(0).getWidth()).toBeCloseTo(595.28, 2);
      if (tool.id === "flatten-pdf") expect(doc.getForm().getFields()).toHaveLength(0);
      if (tool.id === "metadata-scrubber") expect(doc.getProducer()).toBeUndefined();
      if (tool.id === "reverse-pdf") {
        const text = await page.evaluate(async () => (await window.PDFFun.extractPagesTextFromBytes(window.PDFFun.state.outputBytes))[0].text);
        expect(text).toContain("Sample page 3");
      }
      if (tool.id === "two-up-pdf") expect(doc.getPage(0).getWidth()).toBeCloseTo(841.89, 2);
      if (["pdf-grayscale", "pdf-invert-colors", "rasterize-pdf"].includes(tool.id)) {
        const first = await page.evaluate(async () => (await window.PDFFun.extractPagesTextFromBytes(window.PDFFun.state.outputBytes))[0].text);
        expect(first).toBe("");
      }
      if (tool.id === "compress-target") expect(bytes.length).toBeLessThanOrEqual(200 * 1024);
    } else if (name.endsWith(".pptx") || name.endsWith(".zip") || name.endsWith(".docx") || name.endsWith(".epub")) {
      const zip = await JSZip.loadAsync(bytes);
      if (tool.id === "pdf-to-docx-text") {
        expect(await zip.file("word/document.xml").async("string")).toContain("<w:t>Page 3</w:t>");
        expect(await zip.file("word/document.xml").async("string")).toContain("Sample page 3");
      }
      if (tool.id === "pdf-to-epub") {
        expect(Object.keys(zip.files)[0]).toBe("mimetype");
        expect(await zip.file("mimetype").async("string")).toBe("application/epub+zip");
        expect(await zip.file("EPUB/package.opf").async("string")).toContain('idref="page-3"');
        expect(await zip.file("EPUB/page-3.xhtml").async("string")).toContain("Sample page 3");
      }
      if (tool.id === "extract-pdf-images") {
        const keys = Object.keys(zip.files);
        expect(keys).toEqual(["page-1-image-1.png"]);
        const image = await zip.file(keys[0]).async("nodebuffer");
        expect(image.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
        expect([image.readUInt32BE(16), image.readUInt32BE(20)]).toEqual([900, 300]);
      }
      if (tool.id === "compare-pdf-visually") {
        const report = await zip.file("summary.csv").async("string");
        expect(report).toMatch(/1,changed,[1-9]\d*/);
        expect(report).toContain("2,unchanged,0");
        expect(report).toContain("4,added,");
        expect((await zip.file("diff-page-1.png").async("nodebuffer")).subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
      }
      const expectedArchives = {
        "split-pdf-blank-separators": { "section-1.pdf": 1, "section-2.pdf": 2 },
        "group-pdf-orientation": { "portrait.pdf": 2, "landscape.pdf": 1 },
        "split-pdf-batches": { "pages-1-2.pdf": 2, "pages-3-3.pdf": 1 },
        "split-pdf-bookmarks": { "section-1.pdf": 1, "section-2.pdf": 2 },
      };
      if (expectedArchives[tool.id]) {
        const expected = expectedArchives[tool.id];
        expect(Object.keys(zip.files)).toEqual(Object.keys(expected));
        for (const [file, count] of Object.entries(expected)) {
          const member = await PDFDocument.load(await zip.file(file).async("uint8array"));
          expect(member.getPageCount()).toBe(count);
          if (file === "landscape.pdf") expect(member.getPage(0).getRotation().angle).toBe(90);
        }
      }
      if (tool.id === "extract-pdf-attachments") {
        expect(Object.keys(zip.files)).toEqual(["1-sample.txt"]);
        expect(await zip.file("1-sample.txt").async("string")).toBe("PDFFun sample attachment");
      }
      if (name.endsWith(".pptx")) expect(zip.file("ppt/slides/slide3.xml")).toBeTruthy();
      if (tool.id === "split-pages-zip") {
        const entries = Object.keys(zip.files);
        expect(entries).toEqual(["page-1.pdf", "page-2.pdf", "page-3.pdf"]);
        for (const entry of entries) expect((await PDFDocument.load(await zip.file(entry).async("uint8array"))).getPageCount()).toBe(1);
      }
      if (tool.id === "pdf-to-jpg") {
        const image = await zip.file("page-3.jpg").async("nodebuffer");
        expect(image.subarray(0, 3).toString("hex")).toBe("ffd8ff");
      }
    } else if (name.endsWith(".png")) {
      expect(bytes.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
      if (tool.id === "stack-pdf-pages-image") {
        expect(bytes.readUInt32BE(16)).toBe(720);
        expect(bytes.readUInt32BE(20)).toBeGreaterThan(2790);
      }
      if (tool.id === "pdf-contact-sheet") {
        expect(bytes.readUInt32BE(16)).toBe(660);
        expect(bytes.readUInt32BE(20)).toBe(260);
      }
    } else if (name.endsWith(".webp")) {
      expect(bytes.toString("ascii", 8, 12)).toBe("WEBP");
      if (tool.id === "image-to-webp") {
        const pixels = await page.evaluate(async () => {
          const bitmap = await createImageBitmap(window.PDFFun.state.outputBlob);
          try { return [bitmap.width, bitmap.height]; } finally { bitmap.close(); }
        });
        expect(pixels).toEqual([640, 420]);
      }
    } else if (name.endsWith(".json")) {
      const data = JSON.parse(bytes.toString());
      if (tool.id === "export-pdf-comments") {
        expect(data.comments).toEqual([{ page: 1, type: "Text", author: "Reviewer", text: "Review sample note" }]);
      } else if (tool.id === "pdf-accessibility-signals") {
        expect(data.taggedCatalog).toBe(false);
        expect(data.pages).toHaveLength(3);
        expect(data.pages.every(page => page.selectableText)).toBe(true);
      } else if (tool.id === "export-pdf-bookmarks") expect(data.bookmarks).toEqual([{ title: "Sample chapter", depth: 0, page: 2 }]);
      else if (tool.id === "export-pdf-form-values") expect(data.fields).toEqual([{ name: "sample-note", value: "Example form value" }]);
      else {
        expect(data.pageCount).toBe(3);
        expect(data.pages[0].text).toContain("Sample page 1");
      }
    } else if (tool.id === "pdf-link-report") {
      expect(bytes.toString()).toBe("page,destination");
    } else {
      const markers = {
        "find-pdf-text": /"3","Sample page"/, "image-only-pdf-pages": /"4","no","1","yes"/,
        "pdf-metadata-report": /PDFFormatVersion:/, "pdf-form-report": /Fields: 0/,
        "pdf-safety-report": /Embedded attachments: 0/, "file-checksum": /^[a-f0-9]{64}  sample\.txt/m,
        "pdf-page-report": /1,480\.00,620\.00,0,portrait/, "compare-pdf-text": /Page 1: Unchanged/,
        "pdf-to-html": /<section><h2>Page 1<\/h2>/, "pdf-text-statistics": /Words: [1-9]/,
      };
      expect(bytes.toString("utf8")).toMatch(markers[tool.id] || /page|sample|summary/i);
    }
    expect(errors).toEqual([]);
  });
}

test("bad pages clear prior downloads and drag and drop accepts a valid PDF", async ({ page }) => {
  await page.goto("/?tool=split-pdf");
  const sample = await PDFDocument.create();
  for (let i = 0; i < 3; i++) sample.addPage();
  const data = await page.evaluateHandle(bytes => {
    const dt = new DataTransfer();
    dt.items.add(new File([Uint8Array.from(bytes)], "dropped.pdf", { type: "application/pdf" }));
    return dt;
  }, Array.from(await sample.save()));
  await page.locator("#fileDropZone").dispatchEvent("drop", { dataTransfer: data });
  await expect(page.locator("#uploadedFilesList")).toContainText("dropped.pdf");
  await run(page, "#processBtn");
  await page.locator("#optSplitRange").fill("1oops, 99");
  await page.locator("#processBtn").click();
  await expect(page.locator("#toolStatusText")).toContainText("Enter page numbers or ranges");
  await expect(page.locator("#downloadBtn")).toBeDisabled();
});

test("metadata removal deletes supplied metadata", async ({ page }) => {
  await page.goto("/?tool=metadata-scrubber");
  await page.locator("#primaryFileInput").setInputFiles({
    name: "author.pdf", mimeType: "application/pdf", buffer: await pdfFixture(),
  });
  const { bytes } = await run(page, "#processBtn");
  const pdf = await PDFDocument.load(bytes, { updateMetadata: false });
  expect(pdf.getAuthor()).toBeUndefined();
});

test("scanned image takes the actual OCR path without external requests", async ({ page }) => {
  const external = [];
  page.on("request", request => {
    if (/^https?:/.test(request.url()) && !request.url().startsWith("http://127.0.0.1:3417/")) external.push(request.url());
  });
  await page.goto("/?tool=ocr-pdf");
  const png = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 900;
    canvas.height = 350;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, 900, 350);
    ctx.fillStyle = "black";
    ctx.font = "bold 58px Arial";
    ctx.fillText("DOCUMENT TEST", 65, 170);
    return canvas.toDataURL("image/png");
  });
  const pdf = await PDFDocument.create();
  const image = await pdf.embedPng(png);
  pdf.addPage([450, 175]).drawImage(image, { x: 0, y: 0, width: 450, height: 175 });
  await page.locator("#primaryFileInput").setInputFiles({
    name: "scan.pdf", mimeType: "application/pdf", buffer: Buffer.from(await pdf.save()),
  });
  const { bytes } = await run(page, "#processBtn");
  expect(bytes.toString()).toContain("DOCUMENT TEST");
  expect(external).toEqual([]);
});

test("mobile workspace search and theme survive reload", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  if (await page.locator("html").getAttribute("data-theme") === "light") await page.locator("#v6-theme").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.locator("#searchInput").fill("Bates");
  await expect(page.locator(".tool-card")).toHaveCount(1);
  await page.locator(".tool-card").press("Enter");
  await expect(page.locator("#activeToolTitle")).toHaveText("Bates Numbering");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test("favorite and recent tools persist on the local dashboard", async ({ page }) => {
  await page.goto("/?tool=merge-pdf");
  await page.locator("#favoriteTool").click();
  await expect(page.locator("#favoriteTool")).toHaveAttribute("aria-pressed", "true");
  await run(page, "#sampleBtn");
  await page.goto("/studio");
  await expect(page.locator("#studioFavorites").getByRole("link")).toHaveText("Merge PDF");
  await expect(page.locator("#studioRecent").getByRole("link")).toHaveText("Merge PDF");
  await page.locator("#studioClear").click();
  await expect(page.locator("#studioRecent").getByRole("link")).toHaveCount(0);
  await expect(page.locator("#studioFavorites").getByRole("link")).toHaveText("Merge PDF");
});

test("Spanish search and navigator copy persist across pages", async ({ page }) => {
  await page.goto("/");
  await page.locator("#pdffunLocale").selectOption("es");
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  await page.locator("#searchInput").fill("Unir PDF");
  await expect(page.locator(".tool-card h3")).toHaveText("Unir PDF");
  await page.locator(".tool-card").click();
  await expect(page.locator("#selectDocument")).toHaveText("Seleccionar archivos");
  await page.goto("/studio");
  await expect(page.locator("h1")).toHaveText("Mi espacio");
});

test("app shell and local PDF output work offline after install", async ({ page, context }) => {
  await page.goto("/?tool=merge-pdf");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (navigator.serviceWorker.controller) return;
    await new Promise(resolve => navigator.serviceWorker.addEventListener("controllerchange", resolve, { once: true }));
  });
  await page.goto("/studio?navigation-test=transient");
  const queryKeys = await page.evaluate(async () => {
    const names = await caches.keys();
    const entries = await Promise.all(names.map(async name => (await caches.open(name)).keys()));
    return entries.flat().map(entry => new URL(entry.url)).filter(url => url.searchParams.has("navigation-test")).length;
  });
  expect(queryKeys).toBe(0);
  await context.setOffline(true);
  await page.goto("/?tool=merge-pdf");
  await expect(page.locator("#activeToolTitle")).toHaveText("Merge PDF");
  const { bytes } = await run(page, "#sampleBtn");
  expect((await PDFDocument.load(bytes)).getPageCount()).toBe(6);
});

test("a generated collection page leads to the working editor", async ({ page }) => {
  await page.goto("/convert-pdf");
  await page.getByRole("link", { name: "PDF Page to PNG", exact: true }).click();
  await page.getByRole("link", { name: "Open PDF Page to PNG" }).click();
  await expect(page.locator("#activeToolTitle")).toHaveText("PDF Page to PNG");
  await expect(page.locator("#optExtra")).toHaveValue("1");
});

test("form value export skips password fields and keeps ordinary values", async ({ page }) => {
  await page.goto("/?tool=export-pdf-form-values");
  const doc = await PDFDocument.load(await pdfFixture());
  const secret = doc.getForm().createTextField("secret");
  secret.enablePassword();
  secret.setText("never export this value");
  secret.addToPage(doc.getPage(0), { x: 50, y: 420, width: 150, height: 25 });
  await page.locator("#primaryFileInput").setInputFiles({
    name: "password-field.pdf", mimeType: "application/pdf", buffer: Buffer.from(await doc.save()),
  });
  const { bytes } = await run(page, "#processBtn");
  expect(JSON.parse(bytes.toString("utf8"))).toEqual({ fields: [{ name: "client", value: "PDFFun" }] });
});

test.describe("cold tool library", () => {
  test.use({ serviceWorkers: "block" });

  test("PDF engines are requested only when a tool needs them", async ({ page }) => {
    const requested = new Set();
    page.on("request", request => requested.add(new URL(request.url()).pathname));
    await page.goto("/?tool=blank-pdf");
    await expect(page.locator("#activeToolTitle")).toHaveText("Blank PDF Maker");
    expect(requested.has("/vendor/libraries.js")).toBe(false);
    expect(requested.has("/vendor/pdfjs/pdf.min.mjs")).toBe(false);
    const { bytes } = await run(page, "#sampleBtn");
    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(1);
    expect(requested.has("/vendor/libraries.js")).toBe(true);
    expect(requested.has("/vendor/pdfjs/pdf.min.mjs")).toBe(true);
  });
});
