(function () {
  "use strict";

  const { withPdf, dataUrlToUint8Array } = window.PDFFun;
  const name = value => window.PDFLib.PDFName.of(value);
  const open = async ensurePdf => window.PDFLib.PDFDocument.load(await ensurePdf(), { updateMetadata: false });
  const input = (id, title, initial) => `<label>${title}<input id="${id}" value="${initial}"></label>`;
  const options = {
    "edit-pdf-metadata": input("newTitle", "Document title", "Updated title") + input("newAuthor", "Author", "PDFFun user"),
    "pdf-page-labels": input("pagePrefix", "Page label prefix", "Appendix-") +
      '<label>Starting number<input id="labelStart" type="number" min="1" max="1000000" value="1"></label>',
    "fill-pdf-form": '<label>Field values as JSON<textarea id="fieldValues" rows="5">{"sample-note":"Updated example"}</textarea></label>',
    "pdf-poster": '<label>Page number<input id="posterPage" type="number" min="1" value="1"></label>',
  };
  const json = (textResult, data, file) => textResult(JSON.stringify(data, null, 2), file, "application/json");
  const positive = (value, maximum) => {
    const number = Number(value);
    if (!Number.isInteger(number) || number < 1 || number > maximum) throw Error(`Enter a whole number from 1 to ${maximum}.`);
    return number;
  };
  const safeFile = filename => filename.replace(/[\\/\u0000-\u001f\u007f<>:"|?*]/g, "_").replace(/^\.+/, "").slice(0, 150) || "attachment";
  const outputPDF = () => window.PDFLib.PDFDocument.create();

  async function renderedImage(source, page, renderToCanvas, doc) {
    const canvas = await renderToCanvas(await source.getPage(page), 1.7);
    return doc.embedPng(dataUrlToUint8Array(canvas.toDataURL("image/png")));
  }

  const handlers = {
    async "edit-pdf-metadata"(_, { ensurePdf, value, pdfResult }) {
      const title = value("newTitle").trim();
      const author = value("newAuthor").trim();
      if (!title && !author) throw Error("Enter a title or author.");
      const doc = await open(ensurePdf);
      if (title) doc.setTitle(title);
      if (author) doc.setAuthor(author);
      return pdfResult(await doc.save(), "metadata-updated.pdf");
    },

    async "pdf-page-labels"(_, { ensurePdf, value, pdfResult }) {
      const doc = await open(ensurePdf);
      const start = positive(value("labelStart"), 1000000);
      const prefix = window.PDFLib.PDFHexString.fromText(value("pagePrefix").slice(0, 100));
      doc.catalog.set(name("PageLabels"), doc.context.obj({ Nums: [0, { S: name("D"), P: prefix, St: start }] }));
      return pdfResult(await doc.save(), "page-labels.pdf");
    },

    async "attach-pdf-files"(_, { ensurePdf, files, pdfResult }) {
      const doc = await open(ensurePdf);
      if (files.length < 2) throw Error("Select a base PDF first, then at least one attachment.");
      const names = new Set();
      for (const file of files.slice(1)) {
        const filename = safeFile(file.name);
        if (names.has(filename)) throw Error("Attachments must have unique filenames.");
        names.add(filename);
        await doc.attach(await file.arrayBuffer(), filename);
      }
      return pdfResult(await doc.save(), "pdf-with-attachments.pdf");
    },

    async "extract-pdf-attachments"(_, { ensurePdf, textResult }) {
      return withPdf(await ensurePdf(), async pdf => {
        const attachments = Array.from(await pdf.getAttachments() || []);
        if (!attachments.length) throw Error("This PDF has no embedded attachments.");
        const zip = new window.JSZip();
        const names = attachments.map(([, attachment], index) => `${index + 1}-${safeFile(attachment.filename)}`);
        for (const [index, [id, attachment]] of attachments.entries()) {
          const content = attachment.content ?? await pdf.getAttachmentContent(id);
          if (!content) throw Error(`Could not read attachment: ${attachment.filename}`);
          zip.file(names[index], content);
        }
        return {
          ...textResult(names.join("\n"), "attachments.zip", "application/zip"),
          downloadBytes: await zip.generateAsync({ type: "uint8array" }),
        };
      });
    },

    async "fill-pdf-form"(_, { ensurePdf, value, pdfResult }) {
      let data;
      try { data = JSON.parse(value("fieldValues")); } catch { throw Error("Enter valid JSON."); }
      if (!data || Array.isArray(data) || typeof data !== "object" || !Object.keys(data).length) {
        throw Error("Enter a JSON object with at least one field value.");
      }
      const doc = await open(ensurePdf);
      const form = doc.getForm();
      for (const [key, setting] of Object.entries(data)) {
        const field = form.getFieldMaybe(key);
        if (!field || field.isReadOnly()) throw Error(`Field is unavailable for editing: ${key}`);
        if (typeof field.setText === "function" && typeof setting === "string") field.setText(setting);
        else if (typeof field.check === "function" && typeof setting === "boolean") {
          if (setting) field.check();
          else field.uncheck();
        } else if (typeof field.select === "function" && typeof setting === "string" && field.getOptions().includes(setting)) {
          field.select(setting);
        } else {
          throw Error(`Unsupported value for field: ${key}`);
        }
      }
      return pdfResult(await doc.save(), "filled-form.pdf");
    },

    async "export-pdf-form-values"(_, { ensurePdf, textResult }) {
      const doc = await open(ensurePdf);
      const fields = doc.getForm().getFields();
      const data = fields.flatMap(field => {
        const read = field.getText || field.isChecked || field.getSelected;
        if (!read || field.isPassword?.()) return [];
        return [{ name: field.getName(), value: read.call(field) ?? null }];
      });
      return json(textResult, { fields: data }, "form-values.json");
    },

    async "remove-pdf-links"(_, { ensurePdf, pdfResult }) {
      const doc = await open(ensurePdf);
      for (const page of doc.getPages()) {
        const annotations = page.node.Annots();
        if (!annotations) continue;
        for (let index = annotations.size() - 1; index >= 0; index--) {
          const obj = doc.context.lookupMaybe(annotations.get(index), window.PDFLib.PDFDict);
          if (obj?.get(name("Subtype")) === name("Link")) annotations.remove(index);
        }
      }
      return pdfResult(await doc.save(), "links-removed.pdf", "Link annotations were removed. Link text and other PDF actions may remain.");
    },

    async "pdf-booklet"(_, { ensurePdf, renderToCanvas, pdfResult }) {
      return withPdf(await ensurePdf(), async pdf => {
        const doc = await outputPDF();
        const total = Math.ceil(pdf.numPages / 4) * 4;
        const width = 841.89;
        const height = 595.28;
        const margin = 14;
        const cell = width / 2;
        for (let low = 1, high = total; low < high; low += 2, high -= 2) {
          for (const pair of [[high, low], [low + 1, high - 1]]) {
            const sheet = doc.addPage([width, height]);
            for (const [side, number] of pair.entries()) {
              if (number > pdf.numPages) continue;
              const image = await renderedImage(pdf, number, renderToCanvas, doc);
              const size = image.scale(Math.min((cell - 2 * margin) / image.width, (height - 2 * margin) / image.height));
              sheet.drawImage(image, { ...size, x: cell * side + (cell - size.width) / 2, y: (height - size.height) / 2 });
            }
          }
        }
        return pdfResult(await doc.save(), "booklet.pdf", "Print duplex and flip on the short edge.");
      });
    },

    async "pdf-poster"(_, { ensurePdf, renderToCanvas, value, pdfResult }) {
      return withPdf(await ensurePdf(), async pdf => {
        const number = positive(value("posterPage"), pdf.numPages);
        const canvas = await renderToCanvas(await pdf.getPage(number), 2.5);
        const doc = await outputPDF();
        for (let row = 0; row < 2; row++) {
          for (let column = 0; column < 2; column++) {
            const tile = document.createElement("canvas");
            const x = Math.floor(canvas.width * column / 2);
            const y = Math.floor(canvas.height * row / 2);
            tile.width = Math.floor(canvas.width * (column + 1) / 2) - x;
            tile.height = Math.floor(canvas.height * (row + 1) / 2) - y;
            if (!tile.width || !tile.height) throw Error("The selected page is too small to tile.");
            tile.getContext("2d").drawImage(canvas, x, y, tile.width, tile.height, 0, 0, tile.width, tile.height);
            const image = await doc.embedPng(dataUrlToUint8Array(tile.toDataURL("image/png")));
            const size = image.scale(Math.min(567 / Math.ceil(canvas.width / 2), 813 / Math.ceil(canvas.height / 2)));
            doc.addPage([595.28, 841.89]).drawImage(image, { ...size, x: 14, y: 827 - size.height });
          }
        }
        return pdfResult(await doc.save(), "poster-four-sheets.pdf");
      });
    },

    async "remove-blank-pdf-pages"(_, { ensurePdf, renderToCanvas, pdfResult }) {
      const bytes = await ensurePdf();
      const doc = await open(async () => bytes);
      const blank = await withPdf(bytes, async pdf => {
        const indexes = [];
        for (let number = 1; number <= pdf.numPages; number++) {
          const canvas = await renderToCanvas(await pdf.getPage(number), 1);
          const { data } = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height);
          let visible = false;
          for (let offset = 0; offset < data.length; offset += 4) {
            if (data[offset + 3] && Math.min(data[offset], data[offset + 1], data[offset + 2]) < 254) {
              visible = true;
              break;
            }
          }
          if (!visible) indexes.push(number - 1);
        }
        return indexes;
      });
      if (blank.length === doc.getPageCount()) throw Error("Every page appears blank. Keep at least one page.");
      blank.reverse().forEach(index => doc.removePage(index));
      return pdfResult(await doc.save(), "blank-pages-removed.pdf", `Removed ${blank.length} visually blank page(s).`);
    },

    async "export-pdf-bookmarks"(_, { ensurePdf, textResult }) {
      return withPdf(await ensurePdf(), async pdf => {
        const rows = [];
        const queue = (await pdf.getOutline() || []).map(item => ({ item, depth: 0 })).reverse();
        while (queue.length) {
          const { item, depth } = queue.pop();
          let page = null;
          try {
            const dest = typeof item.dest === "string" ? await pdf.getDestination(item.dest) : item.dest;
            if (Array.isArray(dest)) page = (Number.isInteger(dest[0]) ? dest[0] : await pdf.getPageIndex(dest[0])) + 1;
          } catch { /* Bookmarks can point outside the file or to missing destinations. */ }
          rows.push({ title: item.title, depth, page });
          for (const child of [...item.items].reverse()) queue.push({ item: child, depth: depth + 1 });
        }
        return json(textResult, { bookmarks: rows }, "bookmarks.json");
      });
    },

    async "pdf-contact-sheet"(_, { ensurePdf, renderToCanvas, textResult }) {
      return withPdf(await ensurePdf(), async pdf => {
        const count = Math.min(24, pdf.numPages);
        const columns = Math.min(4, count);
        const canvas = document.createElement("canvas");
        canvas.width = columns * 220;
        canvas.height = Math.ceil(count / columns) * 260;
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#e8eaf3";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = "#202239";
        ctx.font = "14px sans-serif";
        for (let index = 0; index < count; index++) {
          const page = await renderToCanvas(await pdf.getPage(index + 1), 0.6);
          const scale = Math.min(188 / page.width, 216 / page.height);
          const x = index % columns * 220;
          const y = Math.floor(index / columns) * 260;
          ctx.drawImage(page, x + (220 - page.width * scale) / 2, y + 12, page.width * scale, page.height * scale);
          ctx.fillText(`Page ${index + 1}`, x + 16, y + 246);
        }
        return {
          ...textResult(`Contact sheet of ${count} out of ${pdf.numPages} pages.`, "contact-sheet.png", "image/png"),
          downloadBytes: dataUrlToUint8Array(canvas.toDataURL("image/png")),
        };
      });
    },
  };

  async function sample(id, original) {
    const { PDFDocument, PDFString } = window.PDFLib;
    const doc = await PDFDocument.load(original);
    if (id === "extract-pdf-attachments") await doc.attach(new TextEncoder().encode("PDFFun sample attachment"), "sample.txt");
    if (id === "remove-blank-pdf-pages" || id === "split-pdf-blank-separators") doc.insertPage(1, [480, 620]);
    if (id === "remove-pdf-links") {
      const page = doc.getPage(0);
      const annotation = doc.context.obj({ Type: name("Annot"), Subtype: name("Link"), Rect: [35, 490, 180, 510],
        A: { S: name("URI"), URI: PDFString.of("https://example.com/") } });
      page.node.addAnnot(doc.context.register(annotation));
    }
    if (id === "group-pdf-orientation") doc.getPage(1).setRotation(window.PDFLib.degrees(90));
    if (id === "export-pdf-bookmarks" || id === "split-pdf-bookmarks") {
      const root = doc.context.register(doc.context.obj({ Type: name("Outlines") }));
      const entry = doc.context.register(doc.context.obj({ Title: PDFString.of("Sample chapter"), Parent: root,
        Dest: [doc.getPage(1).ref, name("Fit")] }));
      const outline = doc.context.lookup(root);
      outline.set(name("First"), entry);
      outline.set(name("Last"), entry);
      outline.set(name("Count"), window.PDFLib.PDFNumber.of(1));
      doc.catalog.set(name("Outlines"), root);
    }
    return doc.save();
  }

  window.PDFFunAdvanced = { handlers, options, sample };
})();
