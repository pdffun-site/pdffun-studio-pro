(function () {
  "use strict";

  const { sanitizeWinAnsi, dataUrlToUint8Array, createTextPdf, extractPagesTextFromBytes, withPdf } = window.PDFFun;
  const numberField = (id, name, setting, min = 1, max = 1000) =>
    `<label>${name}<input id="${id}" type="number" min="${min}" max="${max}" value="${setting}"></label>`;
  const pageField = name => `<label>${name}<input id="extraPages" value="1" placeholder="1, 3-5"></label>`;
  const options = {
    "insert-blank-pages": pageField("Insert after these pages"),
    "duplicate-pages": pageField("Pages to duplicate"),
    "pdf-to-webp": numberField("extraPage", "Page number", 1),
    "blank-pdf": `${numberField("extraCount", "Number of pages", 1, 1, 100)}
      <label>Page size<select id="extraSize"><option value="a4">A4</option><option value="letter">Letter</option><option value="legal">Legal</option></select></label>
      <label>Orientation<select id="extraOrientation"><option value="portrait">Portrait</option><option value="landscape">Landscape</option></select></label>`,
  };

  const escapeHTML = value => String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char]);
  const fileBytes = async file => new Uint8Array(await file.arrayBuffer());
  const csvField = input => `"${String(input).replaceAll('"', '""')}"`;
  const describe = value => value == null || value === "" ? "(none)" : value;
  const zipOutput = async (zip, filename) => ({
    downloadBytes: await zip.generateAsync({ type: "uint8array" }),
    textPreview: Object.keys(zip.files).join("\n"),
    filename,
    mime: "application/zip",
  });

  async function writePages(source, indexes) {
    const output = await window.PDFLib.PDFDocument.create();
    for (const index of indexes) {
      const [page] = await output.copyPages(source, [index]);
      output.addPage(page);
    }
    return output;
  }

  async function pageLayout(id, context) {
    const { PDFDocument } = window.PDFLib;
    const { ensurePdf, value, parsePageSelection, pdfResult } = context;
    const source = await PDFDocument.load(await ensurePdf(), { updateMetadata: false });
    const indexes = source.getPageIndices();
    const pages = source.getPages();
    if (id === "reverse-pdf") {
      const output = await writePages(source, indexes.reverse());
      return pdfResult(await output.save(), "reversed.pdf");
    }
    if (id === "split-pages-zip") {
      const zip = new window.JSZip();
      for (const index of indexes) {
        const output = await writePages(source, [index]);
        zip.file(`page-${index + 1}.pdf`, await output.save());
      }
      return zipOutput(zip, "pdf-pages.zip");
    }
    const output = await PDFDocument.create();
    if (id === "two-up-pdf") {
      const sheetSize = [841.89, 595.28];
      const margin = 20;
      const cellWidth = sheetSize[0] / 2 - margin * 1.5;
      const cellHeight = sheetSize[1] - margin * 2;
      for (const [index, page] of pages.entries()) {
        const sheet = index % 2 === 0 ? output.addPage(sheetSize) : output.getPages().at(-1);
        if (!page.node.Contents()) continue;
        const embedded = await output.embedPage(page);
        const { width, height } = embedded.scale(Math.min(cellWidth / embedded.width, cellHeight / embedded.height));
        sheet.drawPage(embedded, {
          x: margin + (index % 2) * (cellWidth + margin) + (cellWidth - width) / 2,
          y: margin + (cellHeight - height) / 2,
          width,
          height,
        });
      }
    } else {
      const selected = new Set(parsePageSelection(value("extraPages"), indexes.length));
      for (const index of indexes) {
        const [original] = await output.copyPages(source, [index]);
        output.addPage(original);
        if (!selected.has(index)) continue;
        if (id === "insert-blank-pages") {
          const { width, height } = original.getSize();
          output.addPage([width, height]).setRotation(original.getRotation());
        } else {
          const [copy] = await output.copyPages(source, [index]);
          output.addPage(copy);
        }
      }
    }
    return pdfResult(await output.save(), `${id}.pdf`);
  }

  async function imageOperation(id, context) {
    const { PDFDocument } = window.PDFLib;
    const { ensurePdf, renderToCanvas, value, pdfResult } = context;
    const src = await ensurePdf();
    return withPdf(src, async pdf => {
      if (id === "pdf-to-webp") {
        const number = Number(value("extraPage", "1"));
        if (!Number.isInteger(number) || number < 1 || number > pdf.numPages) {
          throw Error(`Enter a page number from 1 to ${pdf.numPages}.`);
        }
        const canvas = await renderToCanvas(await pdf.getPage(number), 2);
        const dataURL = canvas.toDataURL("image/webp", 0.9);
        if (!dataURL.startsWith("data:image/webp;")) throw Error("This browser does not export WebP.");
        return { bytes: src, downloadBytes: dataUrlToUint8Array(dataURL), filename: `page-${number}.webp`, mime: "image/webp" };
      }
      const output = await PDFDocument.create();
      for (let number = 1; number <= pdf.numPages; number++) {
        const page = await pdf.getPage(number);
        const canvas = await renderToCanvas(page, 1.65);
        if (id !== "rasterize-pdf") {
          const ctx = canvas.getContext("2d");
          const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const { data } = pixels;
          for (let index = 0; index < data.length; index += 4) {
            if (id === "pdf-grayscale") {
              const lightness = Math.round(data[index] * 0.2126 + data[index + 1] * 0.7152 + data[index + 2] * 0.0722);
              data[index] = data[index + 1] = data[index + 2] = lightness;
            } else {
              data[index] = 255 - data[index];
              data[index + 1] = 255 - data[index + 1];
              data[index + 2] = 255 - data[index + 2];
            }
          }
          ctx.putImageData(pixels, 0, 0);
        }
        const image = await output.embedPng(dataUrlToUint8Array(canvas.toDataURL("image/png")));
        const { width, height } = page.getViewport({ scale: 1 });
        output.addPage([width, height]).drawImage(image, { x: 0, y: 0, width, height });
      }
      return pdfResult(await output.save(), `${id}.pdf`);
    });
  }

  async function inspectPdf(id, context) {
    const { ensurePdf, textResult } = context;
    const src = await ensurePdf();
    if (id === "pdf-form-report") {
      const document = await window.PDFLib.PDFDocument.load(src, { updateMetadata: false });
      const fields = document.getForm().getFields();
      const result = fields.map(field => {
        const kind = field.constructor.name.replace(/^PDF/, "");
        return `${field.getName()} — ${kind}`;
      });
      return textResult(`PDF form report\nFields: ${fields.length}\n\n${result.join("\n")}`, "pdf-form-report.txt");
    }
    return withPdf(src, async pdf => {
      if (id === "pdf-metadata-report") {
        const { info, metadata } = await pdf.getMetadata();
        const keys = ["Title", "Author", "Subject", "Keywords", "Creator", "Producer", "CreationDate", "ModDate", "PDFFormatVersion"];
        const data = keys.map(key => `${key}: ${describe(info[key])}`).join("\n");
        return textResult(`PDF metadata report\nPages: ${pdf.numPages}\n${data}\nXMP metadata: ${metadata ? "Present" : "Absent"}`, "pdf-metadata.txt");
      }
      if (id === "pdf-safety-report") {
        const [metadata, actions, attachments, fields, openAction] = await Promise.all([
          pdf.getMetadata(), pdf.getJSActions(), pdf.getAttachments(), pdf.getFieldObjects(), pdf.getOpenAction(),
        ]);
        let pagesWithActions = 0;
        let linkCount = 0;
        for (let index = 1; index <= pdf.numPages; index++) {
          const page = await pdf.getPage(index);
          if (await page.getJSActions()) pagesWithActions++;
          linkCount += (await page.getAnnotations()).filter(annotation => annotation.subtype === "Link").length;
        }
        const report = [
          "PDF security inspection",
          "This report lists PDF features. It does not determine whether a document is safe.",
          `Pages: ${pdf.numPages}`,
          `Document JavaScript action groups: ${Object.keys(actions || {}).length}`,
          `Pages with JavaScript actions: ${pagesWithActions}`,
          `Open action: ${openAction ? "Present" : "Not found"}`,
          `Embedded attachments: ${Object.keys(attachments || {}).length}`,
          `Form field names: ${Object.keys(fields || {}).length}`,
          `Link annotations: ${linkCount}`,
          `Digital signature indicator: ${metadata.info.IsSignaturesPresent ? "Present" : "Not found"}`,
        ];
        return textResult(report.join("\n"), "pdf-security-report.txt");
      }
      const dimensions = id === "pdf-page-report";
      const rows = [dimensions ? "page,width_pt,height_pt,rotation,orientation" : "page,destination"];
      for (let index = 1; index <= pdf.numPages; index++) {
        const page = await pdf.getPage(index);
        if (dimensions) {
          const { width, height, rotation } = page.getViewport({ scale: 1 });
          rows.push([index, width.toFixed(2), height.toFixed(2), rotation, width > height ? "landscape" : width < height ? "portrait" : "square"].join(","));
        } else {
          for (const link of (await page.getAnnotations()).filter(annotation => annotation.subtype === "Link")) {
            const target = link.url || link.unsafeUrl || (link.dest ? "Internal destination" : "Unresolved or unsupported action");
            const quoted = /^[\t\r\n=+@-]/.test(target) ? "'" + target : target;
            rows.push(`${index},${csvField(quoted)}`);
          }
        }
      }
      return textResult(rows.join("\n"), dimensions ? "pdf-page-sizes.csv" : "pdf-links.csv", "text/csv");
    });
  }

  async function exportText(id, context) {
    const { ensurePdf, textResult } = context;
    const pages = await extractPagesTextFromBytes(await ensurePdf());
    if (id === "pdf-to-json") {
      return textResult(JSON.stringify({ pageCount: pages.length, pages }, null, 2), "pdf-text.json", "application/json");
    }
    if (id === "pdf-to-html") {
      const sections = pages.map(page => `<section><h2>Page ${page.pageNum}</h2><p>${escapeHTML(page.text)}</p></section>`);
      const html = '<!DOCTYPE html>\n<html lang="en"><meta charset="utf-8"><title>PDF text export</title><main><h1>PDF text export</h1>\n' +
        sections.join("\n") + "\n</main></html>\n";
      return textResult(html, "pdf-text.html", "text/html");
    }
    const sequence = new Intl.Segmenter(undefined, { granularity: "word" });
    const rows = pages.map(({ pageNum, text }) => ({
      pageNum,
      words: [...sequence.segment(text)].filter(part => part.isWordLike).length,
      characters: [...text].length,
    }));
    const words = rows.reduce((sum, row) => sum + row.words, 0);
    const characters = rows.reduce((sum, row) => sum + row.characters, 0);
    const lines = rows.map(row => `Page ${row.pageNum}: ${row.words} words, ${row.characters} characters`);
    return textResult(`PDF text statistics\nPages: ${pages.length}\nWords: ${words}\nCharacters: ${characters}\n\n${lines.join("\n")}`, "pdf-text-statistics.txt");
  }

  const handlers = {
    ...Object.fromEntries(["reverse-pdf", "split-pages-zip", "insert-blank-pages", "duplicate-pages", "two-up-pdf"].map(id => [id, pageLayout])),
    ...Object.fromEntries(["pdf-to-webp", "pdf-grayscale", "pdf-invert-colors", "rasterize-pdf"].map(id => [id, imageOperation])),
    ...Object.fromEntries(["pdf-metadata-report", "pdf-link-report", "pdf-form-report", "pdf-safety-report", "pdf-page-report"].map(id => [id, inspectPdf])),
    ...Object.fromEntries(["pdf-to-json", "pdf-to-html", "pdf-text-statistics"].map(id => [id, exportText])),
    async "interleave-pdfs"(_, { files, pdfResult }) {
      if (files.length < 2) throw Error("Select at least two PDF files.");
      const { PDFDocument } = window.PDFLib;
      const inputs = await Promise.all(files.map(async file => PDFDocument.load(await fileBytes(file))));
      const output = await PDFDocument.create();
      const longest = Math.max(...inputs.map(input => input.getPageCount()));
      for (let index = 0; index < longest; index++) {
        for (const input of inputs) {
          if (index >= input.getPageCount()) continue;
          const [page] = await output.copyPages(input, [index]);
          output.addPage(page);
        }
      }
      return pdfResult(await output.save(), "interleaved.pdf");
    },
    async "blank-pdf"(_, { value, pdfResult }) {
      const count = Number(value("extraCount", "1"));
      if (!Number.isInteger(count) || count < 1 || count > 100) throw Error("Choose between 1 and 100 pages.");
      const size = { a4: [595.28, 841.89], letter: [612, 792], legal: [612, 1008] }[value("extraSize")];
      if (!size) throw Error("Choose a paper size.");
      if (value("extraOrientation") === "landscape") size.reverse();
      const doc = await window.PDFLib.PDFDocument.create();
      for (let page = 0; page < count; page++) doc.addPage(size);
      return pdfResult(await doc.save(), "blank.pdf");
    },
    async "text-to-pdf"(_, { files, pdfResult }) {
      if (!files.length) throw Error("Select a text file.");
      const input = await files[0].text();
      if (!sanitizeWinAnsi(input).trim()) throw Error("This export requires printable Latin text.");
      const note = sanitizeWinAnsi(input) === input.replace(/\r/g, "") ? undefined :
        "Some characters could not be represented in the built-in PDF font.";
      return pdfResult(await createTextPdf(files[0].name, input), "text-document.pdf", note);
    },
    async "combine-text-files"(_, { files, textResult }) {
      if (files.length < 2) throw Error("Select at least two text files.");
      const sections = await Promise.all(files.map(async file => `${file.name}\n${await file.text()}`));
      return textResult(sections.join("\n\n"), "combined.txt");
    },
    async "normalize-text"(_, { files, textResult }) {
      if (!files.length) throw Error("Select a text file.");
      const input = await files[0].text();
      const normalized = input.replace(/\r\n?/g, "\n").split("\n").map(line => line.replace(/[\t ]+/g, " ").trim()).join("\n").replace(/\n{3,}/g, "\n\n").trim();
      if (!normalized) throw Error("The file contains no text beyond whitespace.");
      return textResult(normalized + "\n", "cleaned.txt");
    },
    async "file-checksum"(_, { files, textResult }) {
      if (!files.length) throw Error("Select a file.");
      const digest = await crypto.subtle.digest("SHA-256", await files[0].arrayBuffer());
      const hex = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
      return textResult(`${hex}  ${files[0].name}\n`, "sha256.txt");
    },
    async "compare-pdf-text"(_, { files, textResult }) {
      if (files.length !== 2) throw Error("Select exactly two PDF files.");
      const [before, after] = await Promise.all(files.map(async file => extractPagesTextFromBytes(await fileBytes(file))));
      const lines = [`Compare PDF text\nOriginal: ${files[0].name}\nRevised: ${files[1].name}`];
      for (let index = 0; index < Math.max(before.length, after.length); index++) {
        const first = before[index];
        const second = after[index];
        let result = "Unchanged";
        if (!first) result = "Added";
        else if (!second) result = "Removed";
        else if (first.text !== second.text) result = "Changed";
        else if (!first.text) result = "No selectable text in either file";
        lines.push(`Page ${index + 1}: ${result}`);
        if (["Changed", "Added", "Removed"].includes(result)) {
          lines.push(`Original: ${first?.text || "(none)"}\nRevised: ${second?.text || "(none)"}`);
        }
      }
      return textResult(lines.join("\n\n"), "pdf-text-comparison.txt");
    },
  };

  window.PDFFunExtra = { handlers, options };
})();
