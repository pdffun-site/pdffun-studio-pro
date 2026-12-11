(function () {
  "use strict";

  const { withPdf, extractPagesTextFromBytes, createTextPdf, dataUrlToUint8Array, sanitizeWinAnsi } = window.PDFFun;
  const create = () => window.PDFLib.PDFDocument.create();
  const load = async ensurePdf => window.PDFLib.PDFDocument.load(await ensurePdf(), { updateMetadata: false });
  const name = value => window.PDFLib.PDFName.of(value);
  const xml = text => String(text).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "")
    .replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[char]);
  const input = (id, title, value) => `<label>${title}<input id="${id}" value="${value}"></label>`;
  const number = (id, title, value, min, max) => `<label>${title}<input id="${id}" type="number" value="${value}" min="${min}" max="${max}"></label>`;
  const options = {
    "pdf-to-epub": input("epubTitle", "Book title", "PDF text edition"),
    "add-pdf-note": number("notePage", "Page number", 1, 1, 10000) +
      '<label>Note text<textarea id="noteText">Review this page.</textarea></label>',
    "add-pdf-contents": '<label>One entry per line as page | title<textarea id="contentsEntries" rows="4">1 | Introduction\n2 | Details</textarea></label>',
    "set-pdf-language": input("documentLanguage", "Document language tag (e.g. en, es-MX)", "en-US"),
    "pdf-print-trim-marks": number("trimMargin", "Space outside trim (points)", 18, 12, 144),
    "redact-pdf-rectangle": number("redactPage", "Page number", 1, 1, 10000) +
      number("redactLeft", "Left (points)", 30, 0, 10000) + number("redactTop", "Top (points)", 32, 0, 10000) +
      number("redactWidth", "Width (points)", 320, 1, 10000) + number("redactHeight", "Height (points)", 68, 1, 10000),
  };
  const reviews = new Set(["Text", "FreeText", "Highlight", "Underline", "Squiggly", "StrikeOut", "Caret", "Stamp", "Ink", "Square", "Circle", "Polygon", "PolyLine", "Line"]);
  const png = canvas => dataUrlToUint8Array(canvas.toDataURL("image/png"));

  function integer(raw, min, max) {
    const value = Number(raw);
    if (!String(raw).trim() || !Number.isInteger(value) || value < min || value > max) {
      throw Error(`Use a whole number from ${min} through ${max}.`);
    }
    return value;
  }

  function canvasOf(width, height) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    return canvas;
  }

  function archiveResult(bytes, filename, mime, text) {
    return { downloadBytes: bytes, filename, mime, textPreview: text };
  }

  async function textPages(ensurePdf) {
    const pages = await extractPagesTextFromBytes(await ensurePdf());
    if (!pages.some(page => page.text.trim())) throw Error("This PDF has no selectable text. Run OCR first.");
    return pages;
  }

  const docxMime = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  const wordNamespace = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";

  async function makeDocx(pages) {
    const zip = new window.JSZip();
    zip.file("[Content_Types].xml", '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
    zip.file("_rels/.rels", '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
    const body = pages.map((page, index) => {
      const heading = page.pageNum == null ? "" : `<w:p>${index ? "<w:pPr><w:pageBreakBefore/></w:pPr>" : ""}<w:r><w:rPr><w:b/></w:rPr><w:t>Page ${page.pageNum}</w:t></w:r></w:p>`;
      const paragraphs = page.text.split(/\r?\n/).map(line => `<w:p><w:r><w:t xml:space="preserve">${xml(line)}</w:t></w:r></w:p>`);
      return heading + paragraphs.join("");
    }).join("");
    zip.file("word/document.xml", `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="${wordNamespace}"><w:body>${body}<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>`);
    return zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
  }

  async function boundedText(entry) {
    if (!entry) throw Error("This DOCX has no main document XML part.");
    return new Promise((resolve, reject) => {
      const chunks = [];
      let size = 0;
      const stream = entry.internalStream("uint8array");
      stream.on("data", chunk => {
        size += chunk.byteLength;
        if (size > 5 * 1024 * 1024) {
          stream.pause();
          reject(Error("The DOCX main document exceeds 5 MB of XML."));
          return;
        }
        chunks.push(chunk);
      });
      stream.on("error", reject);
      stream.on("end", () => {
        const decoder = new TextDecoder();
        resolve(chunks.map(chunk => decoder.decode(chunk, { stream: true })).join("") + decoder.decode());
      });
      stream.resume();
    });
  }

  async function makeEpub(pages, title) {
    const zip = new window.JSZip();
    const type = "application/epub+zip";
    zip.file("mimetype", type, { compression: "STORE" });
    zip.file("META-INF/container.xml", '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="EPUB/package.opf" media-type="application/oebps-package+xml"/></rootfiles></container>');
    const xhtml = (heading, body) => `<?xml version="1.0" encoding="UTF-8"?><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="und"><head><title>${xml(heading)}</title></head><body>${body}</body></html>`;
    let manifest = '<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>';
    let spine = "";
    const entries = [];
    for (const page of pages) {
      const id = `page-${page.pageNum}`;
      const label = `Page ${page.pageNum}`;
      manifest += `<item id="${id}" href="${id}.xhtml" media-type="application/xhtml+xml"/>`;
      spine += `<itemref idref="${id}"/>`;
      entries.push(`<li><a href="${id}.xhtml">${label}</a></li>`);
      zip.file(`EPUB/${id}.xhtml`, xhtml(label, `<h1>${label}</h1><p>${xml(page.text || "No selectable text on this page.")}</p>`));
    }
    zip.file("EPUB/nav.xhtml", xhtml("Contents", `<nav epub:type="toc"><h1>Contents</h1><ol>${entries.join("")}</ol></nav>`));
    const modified = new Date().toISOString().replace(/\.\d+Z$/, "Z");
    zip.file("EPUB/package.opf", `<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="book-id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="book-id">urn:uuid:${crypto.randomUUID()}</dc:identifier><dc:title>${xml(title)}</dc:title><dc:language>und</dc:language><meta property="dcterms:modified">${modified}</meta></metadata><manifest>${manifest}</manifest><spine>${spine}</spine></package>`);
    return zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
  }

  function reviewType(annotation) {
    return annotation?.get(name("Subtype"))?.decodeText?.() || "";
  }

  function textFromPdfObject(value) {
    return value?.decodeText?.() || "";
  }

  async function transformPages(src, renderToCanvas, transform) {
    return withPdf(src, async source => {
      const doc = await create();
      for (let number = 1; number <= source.numPages; number++) {
        const page = await source.getPage(number);
        const viewport = page.getViewport({ scale: 1 });
        const canvas = await renderToCanvas(page, 1.7);
        await transform(doc, canvas, viewport, number, source.numPages);
      }
      return doc.save();
    });
  }

  async function imageCanvas(image) {
    if (!image?.width || !image?.height || image.width * image.height > 16000000) return null;
    const canvas = canvasOf(image.width, image.height);
    const context = canvas.getContext("2d");
    if (image.bitmap) {
      context.drawImage(image.bitmap, 0, 0);
      return canvas;
    }
    if (!image.data) return null;
    const { ImageKind } = window.pdfjsLib;
    const pixels = context.createImageData(image.width, image.height);
    const bytes = image.data;
    for (let row = 0; row < image.height; row++) {
      for (let column = 0; column < image.width; column++) {
        const index = row * image.width + column;
        const position = index * 4;
        if (image.kind === ImageKind.RGBA_32BPP) {
          for (let channel = 0; channel < 4; channel++) pixels.data[position + channel] = bytes[position + channel];
        } else if (image.kind === ImageKind.RGB_24BPP) {
          for (let channel = 0; channel < 3; channel++) pixels.data[position + channel] = bytes[index * 3 + channel];
          pixels.data[position + 3] = 255;
        } else if (image.kind === ImageKind.GRAYSCALE_1BPP) {
          const bit = (bytes[row * Math.ceil(image.width / 8) + (column >> 3)] >> (7 - (column & 7))) & 1;
          pixels.data[position] = pixels.data[position + 1] = pixels.data[position + 2] = bit * 255;
          pixels.data[position + 3] = 255;
        } else return null;
      }
    }
    context.putImageData(pixels, 0, 0);
    return canvas;
  }

  const handlers = {
    async "pdf-to-docx-text"(_, { ensurePdf }) {
      const pages = await textPages(ensurePdf);
      return archiveResult(await makeDocx(pages), "pdf-text.docx", docxMime, `${pages.length} page(s) of editable text.`);
    },

    async "docx-to-pdf-text"(_, { files, pdfResult }) {
      if (!files.length) throw Error("Select a DOCX.");
      if (files[0].size > 30 * 1024 * 1024) throw Error("Choose a DOCX smaller than 30 MB.");
      const zip = await window.JSZip.loadAsync(await files[0].arrayBuffer());
      const text = await boundedText(zip.file("word/document.xml"));
      const dom = new DOMParser().parseFromString(text, "application/xml");
      if (dom.getElementsByTagName("parsererror").length || dom.documentElement.localName !== "document") {
        throw Error("The DOCX main document is invalid.");
      }
      const namespace = dom.documentElement.namespaceURI;
      if (![wordNamespace, "http://purl.oclc.org/ooxml/wordprocessingml/main"].includes(namespace)) throw Error("Unsupported Word XML namespace.");
      const paragraphs = Array.from(dom.getElementsByTagNameNS(namespace, "p"), entry => {
        const nodes = entry.getElementsByTagNameNS(namespace, "*");
        return Array.from(nodes, node => node.localName === "t" ? node.textContent :
          node.localName === "tab" ? "    " : ["br", "cr"].includes(node.localName) ? "\n" : "").join("");
      });
      const content = paragraphs.join("\n");
      if (!sanitizeWinAnsi(content).trim()) throw Error("No text supported by the built-in PDF font was found.");
      return pdfResult(await createTextPdf("Document text", content), "docx-text.pdf",
        "Layout and images are omitted. Characters outside the built-in font may be omitted.");
    },

    async "pdf-to-epub"(_, { ensurePdf, value }) {
      const title = value("epubTitle").trim().slice(0, 150);
      if (!title) throw Error("Enter a book title.");
      const pages = await textPages(ensurePdf);
      return archiveResult(await makeEpub(pages, title), "pdf-text.epub", "application/epub+zip", `${title} · ${pages.length} chapter(s)`);
    },

    async "export-pdf-comments"(_, { ensurePdf, textResult }) {
      const doc = await load(ensurePdf);
      const comments = [];
      for (const [index, page] of doc.getPages().entries()) {
        const annotations = page.node.Annots();
        for (let i = 0; annotations && i < annotations.size(); i++) {
          const annotation = doc.context.lookupMaybe(annotations.get(i), window.PDFLib.PDFDict);
          const type = reviewType(annotation);
          const text = textFromPdfObject(annotation?.get(name("Contents")));
          if (reviews.has(type) && text) {
            comments.push({ page: index + 1, type, author: textFromPdfObject(annotation.get(name("T"))), text });
          }
        }
      }
      return textResult(JSON.stringify({ comments }, null, 2), "comments.json", "application/json");
    },

    async "add-pdf-note"(_, { ensurePdf, value, pdfResult }) {
      const doc = await load(ensurePdf);
      const page = doc.getPage(integer(value("notePage"), 1, doc.getPageCount()) - 1);
      const text = value("noteText").trim();
      if (!text || text.length > 1000) throw Error("Enter a note of up to 1,000 characters.");
      const box = page.getCropBox();
      const { PDFHexString } = window.PDFLib;
      const x = box.x + Math.max(0, box.width - 42);
      const y = box.y + Math.max(0, box.height - 42);
      const annotation = doc.context.obj({
        Type: name("Annot"), Subtype: name("Text"),
        Rect: [x, y, Math.min(x + 22, box.x + box.width), Math.min(y + 22, box.y + box.height)],
        Contents: PDFHexString.fromText(text), Name: name("Comment"), C: [1, 0.83, 0.11], Open: false, P: page.ref,
      });
      page.node.addAnnot(doc.context.register(annotation));
      return pdfResult(await doc.save(), "pdf-with-note.pdf");
    },

    async "add-pdf-contents"(_, { ensurePdf, value, pdfResult }) {
      const doc = await load(ensurePdf);
      const pages = doc.getPages();
      const rows = value("contentsEntries").split(/\r?\n/).filter(line => line.trim()).map(line => {
        const match = line.match(/^\s*(\d+)\s*\|\s*(\S.*)$/);
        if (!match) throw Error("Enter entries as page | title.");
        const pageNumber = integer(match[1], 1, pages.length);
        return { pageNumber, label: sanitizeWinAnsi(match[2]).trim() };
      });
      if (!rows.length || rows.length > 200) throw Error("Enter between 1 and 200 entries.");
      const font = await doc.embedFont(window.PDFLib.StandardFonts.Helvetica);
      const chunks = Math.ceil(rows.length / 23);
      let contents;
      for (const [index, row] of rows.entries()) {
        const position = index % 23;
        if (position === 0) {
          contents = doc.insertPage(Math.floor(index / 23), [612, 792]);
          contents.drawText("Contents", { x: 55, y: 730, font, size: 25 });
        }
        const y = 675 - position * 26;
        if (!row.label || font.widthOfTextAtSize(row.label, 12) > 450) throw Error("Use shorter titles with characters supported by the built-in PDF font.");
        contents.drawText(row.label, { x: 55, y, font, size: 12, color: window.PDFLib.rgb(0.2, 0.15, 0.55) });
        contents.drawText(String(row.pageNumber + chunks), { x: 525, y, font, size: 12 });
        contents.node.addAnnot(doc.context.register(doc.context.obj({
          Type: name("Annot"), Subtype: name("Link"), Rect: [53, y - 4, 558, y + 14], Border: [0, 0, 0],
          Dest: [pages[row.pageNumber - 1].ref, name("Fit")],
        })));
      }
      return pdfResult(await doc.save(), "pdf-with-contents.pdf");
    },

    async "set-pdf-language"(_, { ensurePdf, value, pdfResult }) {
      let language;
      try { [language] = Intl.getCanonicalLocales(value("documentLanguage").trim()); } catch { throw Error("Enter a valid language tag, such as en-US or es-MX."); }
      if (!language) throw Error("Enter a document language.");
      const doc = await load(ensurePdf);
      doc.catalog.set(name("Lang"), window.PDFLib.PDFHexString.fromText(language));
      return pdfResult(await doc.save(), "pdf-with-language.pdf");
    },

    async "pdf-accessibility-signals"(_, { ensurePdf, textResult }) {
      const bytes = await ensurePdf();
      const doc = await load(async () => bytes);
      const report = await withPdf(bytes, async pdf => {
        const pages = [];
        for (let number = 1; number <= pdf.numPages; number++) {
          const page = await pdf.getPage(number);
          const content = await page.getTextContent();
          pages.push({ page: number, selectableText: content.items.some(item => item.str?.trim()), structureTree: !!await page.getStructTree() });
        }
        return { language: textFromPdfObject(doc.catalog.lookupMaybe(name("Lang"), window.PDFLib.PDFString, window.PDFLib.PDFHexString)) || null,
          title: doc.getTitle() || null, taggedCatalog: doc.catalog.has(name("StructTreeRoot")), pages,
          scope: "Document signals only. This report does not determine accessibility conformance." };
      });
      return textResult(JSON.stringify(report, null, 2), "accessibility-signals.json", "application/json");
    },

    async "mirror-pdf-pages"(_, { ensurePdf, renderToCanvas, pdfResult }) {
      const bytes = await transformPages(await ensurePdf(), renderToCanvas, async (doc, canvas, { width, height }) => {
        const flip = canvasOf(canvas.width, canvas.height);
        const ctx = flip.getContext("2d");
        ctx.translate(canvas.width, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(canvas, 0, 0);
        const image = await doc.embedPng(png(flip));
        doc.addPage([width, height]).drawImage(image, { x: 0, y: 0, width, height });
      });
      return pdfResult(bytes, "mirrored.pdf");
    },

    async "extract-pdf-images"(_, { ensurePdf }) {
      return withPdf(await ensurePdf(), async pdf => {
        const zip = new window.JSZip();
        const files = [];
        const ops = window.pdfjsLib.OPS;
        for (let number = 1; number <= pdf.numPages; number++) {
          const page = await pdf.getPage(number);
          const { fnArray, argsArray } = await page.getOperatorList();
          const seen = new Set();
          let index = 0;
          for (const [position, operation] of fnArray.entries()) {
            const [entry] = argsArray[position] || [];
            let image;
            if (operation === ops.paintInlineImageXObject) image = entry;
            else if ([ops.paintImageXObject, ops.paintImageXObjectRepeat].includes(operation) && typeof entry === "string") {
              if (seen.has(entry)) continue;
              seen.add(entry);
              const cache = entry.startsWith("g_") ? page.commonObjs : page.objs;
              image = await new Promise(resolve => cache.get(entry, resolve));
            } else continue;
            const canvas = await imageCanvas(image);
            if (!canvas) continue;
            const filename = `page-${number}-image-${++index}.png`;
            zip.file(filename, png(canvas));
            files.push(filename);
          }
        }
        if (!files.length) throw Error("No supported embedded raster images were found.");
        return archiveResult(await zip.generateAsync({ type: "uint8array" }), "embedded-images.zip", "application/zip", files.join("\n"));
      });
    },

    async "searchable-pdf-ocr"(_, { ensurePdf, renderToCanvas, createOcrWorker, pdfResult }) {
      const original = await ensurePdf();
      const doc = await create();
      const { StandardFonts, setTextRenderingMode, TextRenderingMode } = window.PDFLib;
      const font = await doc.embedFont(StandardFonts.Helvetica);
      let worker;
      let recognized = 0;
      try {
        await withPdf(original, async source => {
          if (source.numPages > 10) throw Error("Select up to 10 scanned pages.");
          for (let number = 1; number <= source.numPages; number++) {
            const page = await source.getPage(number);
            const { width, height } = page.getViewport({ scale: 1 });
            const canvas = await renderToCanvas(page, 2.2);
            const image = await doc.embedPng(png(canvas));
            const output = doc.addPage([width, height]);
            output.drawImage(image, { x: 0, y: 0, width, height });
            worker ??= await createOcrWorker("eng");
            const { data } = await worker.recognize(canvas, {}, { tsv: true });
            output.pushOperators(setTextRenderingMode(TextRenderingMode.Invisible));
            for (const row of (data.tsv || "").trim().split("\n").slice(1)) {
              const [level, , , , , , left, top, w, h, conf, word] = row.split("\t");
              const text = sanitizeWinAnsi(word || "").trim();
              if (level !== "5" || !(Number(conf) >= 0) || !text || !(Number(w) > 0 && Number(h) > 0)) continue;
              const size = Math.min(Number(h) * height / canvas.height, Number(w) * width / canvas.width / font.widthOfTextAtSize(text, 1));
              if (!Number.isFinite(size) || size <= 0) continue;
              output.drawText(text, { x: Number(left) * width / canvas.width,
                y: height - (Number(top) + Number(h)) * height / canvas.height, font, size });
              recognized++;
            }
            output.pushOperators(setTextRenderingMode(TextRenderingMode.Fill));
          }
        });
      } finally {
        if (worker) await worker.terminate();
      }
      if (!recognized) throw Error("No supported English text was recognized.");
      return pdfResult(await doc.save(), "searchable-scan.pdf", `Added searchable text for ${recognized} recognized word(s).`);
    },

    async "remove-pdf-review-markup"(_, { ensurePdf, pdfResult }) {
      const doc = await load(ensurePdf);
      let removed = 0;
      for (const page of doc.getPages()) {
        const annotations = page.node.Annots();
        for (let i = (annotations?.size() ?? 0) - 1; i >= 0; i--) {
          const annotation = doc.context.lookupMaybe(annotations.get(i), window.PDFLib.PDFDict);
          if (reviews.has(reviewType(annotation)) || reviewType(annotation) === "Popup") {
            annotations.remove(i);
            removed++;
          }
        }
      }
      return pdfResult(await doc.save(), "review-markup-removed.pdf", `Removed ${removed} review annotation(s) from pages.`);
    },

    async "pdf-print-trim-marks"(_, { ensurePdf, renderToCanvas, value, pdfResult }) {
      const margin = integer(value("trimMargin"), 12, 144);
      const bytes = await transformPages(await ensurePdf(), renderToCanvas, async (doc, canvas, { width, height }) => {
        const image = await doc.embedPng(png(canvas));
        const page = doc.addPage([width + 2 * margin, height + 2 * margin]);
        page.drawImage(image, { x: margin, y: margin, width, height });
        page.setTrimBox(margin, margin, width, height);
        const color = window.PDFLib.rgb(0, 0, 0);
        for (const [x, dx] of [[margin, -1], [margin + width, 1]]) for (const [y, dy] of [[margin, -1], [margin + height, 1]]) {
          page.drawLine({ start: { x: x + 3 * dx, y }, end: { x: x + (margin - 2) * dx, y }, color, thickness: 0.45 });
          page.drawLine({ start: { x, y: y + 3 * dy }, end: { x, y: y + (margin - 2) * dy }, color, thickness: 0.45 });
        }
      });
      return pdfResult(bytes, "trim-marks.pdf");
    },

    async "redact-pdf-rectangle"(_, { ensurePdf, renderToCanvas, value, pdfResult }) {
      const selected = integer(value("redactPage"), 1, 10000);
      const left = integer(value("redactLeft"), 0, 10000);
      const top = integer(value("redactTop"), 0, 10000);
      const span = integer(value("redactWidth"), 1, 10000);
      const depth = integer(value("redactHeight"), 1, 10000);
      const bytes = await transformPages(await ensurePdf(), renderToCanvas, async (doc, canvas, { width, height }, number, total) => {
        if (selected > total) throw Error("The selected page does not exist.");
        if (number === selected) {
          if (left + span > width || top + depth > height) throw Error("The selected rectangle extends outside the page.");
          const ctx = canvas.getContext("2d");
          const x = Math.floor(left * canvas.width / width);
          const y = Math.floor(top * canvas.height / height);
          ctx.fillStyle = "#000000";
          ctx.fillRect(x, y, Math.ceil((left + span) * canvas.width / width) - x,
            Math.ceil((top + depth) * canvas.height / height) - y);
        }
        const image = await doc.embedPng(png(canvas));
        doc.addPage([width, height]).drawImage(image, { x: 0, y: 0, width, height });
      });
      return pdfResult(bytes, "redacted-image-only.pdf", "Review the marked region before sharing the image-only output.");
    },
  };

  async function sample(id, original) {
    const { PDFHexString } = window.PDFLib;
    if (id === "docx-to-pdf-text") {
      return { bytes: await makeDocx([{ text: "Sample Word paragraph\nSecond paragraph" }]), name: "sample.docx", type: docxMime };
    }
    if (["extract-pdf-images", "searchable-pdf-ocr"].includes(id)) {
      const doc = await create();
      const canvas = canvasOf(900, 300);
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, 900, 300);
      ctx.fillStyle = "#111";
      ctx.font = "bold 62px sans-serif";
      ctx.fillText("LOCAL DOCUMENT OCR", 45, 160);
      const image = await doc.embedPng(png(canvas));
      doc.addPage([450, 150]).drawImage(image, { x: 0, y: 0, width: 450, height: 150 });
      return { bytes: await doc.save(), name: "sample-scan.pdf", type: "application/pdf" };
    }
    if (["export-pdf-comments", "remove-pdf-review-markup"].includes(id)) {
      const doc = await window.PDFLib.PDFDocument.load(original);
      const page = doc.getPage(0);
      page.node.addAnnot(doc.context.register(doc.context.obj({
        Type: name("Annot"), Subtype: name("Text"), Rect: [90, 150, 112, 172],
        Contents: PDFHexString.fromText("Review sample note"), T: PDFHexString.fromText("Reviewer"),
      })));
      page.node.addAnnot(doc.context.register(doc.context.obj({
        Type: name("Annot"), Subtype: name("Link"), Rect: [95, 190, 170, 210],
        Dest: [doc.getPage(1).ref, name("Fit")],
      })));
      return { bytes: await doc.save(), name: "sample-reviewed.pdf", type: "application/pdf" };
    }
    return null;
  }

  window.PDFFunPublishing = { handlers, options, sample };
})();
