(function () {
  "use strict";

  const { withPdf, dataUrlToUint8Array, sanitizeWinAnsi } = window.PDFFun;
  const pdf = () => window.PDFLib.PDFDocument.create();
  const load = async ensurePdf => window.PDFLib.PDFDocument.load(await ensurePdf());
  const count = (raw, min, max) => {
    const number = Number(raw);
    if (!Number.isInteger(number) || number < min || number > max) {
      throw Error(`Enter a whole number from ${min} to ${max}.`);
    }
    return number;
  };
  const numeric = (id, label, initial, min, max) =>
    `<label>${label}<input id="${id}" type="number" min="${min}" max="${max}" value="${initial}"></label>`;
  const options = {
    "expand-pdf-margins": numeric("paperMargin", "Margin on each edge (points)", 24, 1, 288),
    "pad-pdf-page-count": numeric("paperMultiple", "Page-count multiple", 4, 2, 32),
    "split-pdf-batches": numeric("paperBatch", "Pages per file", 2, 1, 10000),
    "lined-paper-pdf": numeric("paperSpacing", "Line spacing (millimeters)", 8, 4, 20),
    "graph-paper-pdf": numeric("paperSpacing", "Grid spacing (millimeters)", 5, 2, 20),
    "image-to-webp": numeric("photoQuality", "WebP quality (percent)", 85, 1, 100),
  };

  async function pdfArchive(source, groups, filename) {
    const zip = new window.JSZip();
    for (const [title, indexes] of groups) {
      const doc = await pdf();
      const pages = await doc.copyPages(source, indexes);
      pages.forEach(page => doc.addPage(page));
      zip.file(title, await doc.save());
    }
    return {
      filename,
      mime: "application/zip",
      textPreview: Array.from(groups, ([title, indexes]) => `${title} · ${indexes.length} page(s)`).join("\n"),
      downloadBytes: await zip.generateAsync({ type: "uint8array" }),
    };
  }

  async function renderPaper(id, { value, pdfResult }) {
    const graph = id === "graph-paper-pdf";
    const step = count(value("paperSpacing"), graph ? 2 : 4, 20) * 72 / 25.4;
    const doc = await pdf();
    const page = doc.addPage([595.28, 841.89]);
    const margin = 36;
    const right = page.getWidth() - margin;
    const top = page.getHeight() - margin;
    const color = window.PDFLib.rgb(0.63, 0.67, 0.74);
    const line = (x1, y1, x2, y2) => page.drawLine({
      start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness: 0.45, color,
    });
    const gridRight = graph ? margin + Math.floor((right - margin) / step) * step : right;
    for (let y = margin; y <= top; y += step) line(margin, y, gridRight, y);
    if (graph) {
      const gridTop = margin + Math.floor((top - margin) / step) * step;
      for (let x = margin; x <= gridRight + 0.001; x += step) line(x, margin, x, gridTop);
    }
    return pdfResult(await doc.save(), graph ? "graph-paper.pdf" : "lined-paper.pdf");
  }

  function parseCsv(text) {
    const rows = [];
    let row = [];
    let field = "";
    let quoted = false;
    let closed = false;
    function endField() {
      row.push(field);
      field = "";
      closed = false;
    }
    function endRow() {
      endField();
      rows.push(row);
      row = [];
    }
    const input = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
    for (let index = 0; index < input.length; index++) {
      const char = input[index];
      if (quoted) {
        if (char === '"' && input[index + 1] === '"') {
          field += '"';
          index++;
        } else if (char === '"') {
          quoted = false;
          closed = true;
        } else field += char;
      } else if (char === ",") endField();
      else if (char === "\n") endRow();
      else if (char === '"' && !field && !closed) quoted = true;
      else if (closed || char === '"') throw Error("Invalid CSV quoting.");
      else field += char;
    }
    if (quoted) throw Error("CSV contains an unclosed quoted field.");
    if (row.length || field || closed) endRow();
    if (!rows.length) throw Error("The CSV file is empty.");
    if (rows.some(cells => cells.length !== rows[0].length)) throw Error("Each CSV row must contain the same number of columns.");
    if (rows[0].length > 16) throw Error("Use a CSV with up to 16 columns.");
    return rows;
  }

  function wrapCell(source, font, width, size) {
    const lines = [];
    for (const paragraph of sanitizeWinAnsi(source).replace(/\t/g, " ").split("\n")) {
      let line = "";
      for (const char of paragraph) {
        if (line && font.widthOfTextAtSize(line + char, size) > width) {
          lines.push(line);
          line = "";
        }
        line += char;
      }
      lines.push(line);
    }
    return lines;
  }

  async function csvToPdf(file) {
    if (!file) throw Error("Select a CSV document.");
    const rows = parseCsv(await file.text());
    const doc = await pdf();
    const { rgb, StandardFonts } = window.PDFLib;
    const regular = await doc.embedFont(StandardFonts.Helvetica);
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);
    const width = 842;
    const height = 595;
    const margin = 28;
    const cellWidth = (width - margin * 2) / rows[0].length;
    const fontSize = 9;
    const lineHeight = 12;
    let page;
    let top;
    function nextSheet() {
      page = doc.addPage([width, height]);
      top = height - margin;
    }
    function drawRow(lines, rowHeight, font, header) {
      lines.forEach((cell, index) => {
        const x = margin + index * cellWidth;
        page.drawRectangle({ x, y: top - rowHeight, width: cellWidth, height: rowHeight,
          borderWidth: 0.5, color: header ? rgb(0.92, 0.94, 0.98) : rgb(1, 1, 1), borderColor: rgb(0.73, 0.76, 0.82) });
        cell.forEach((line, lineIndex) => page.drawText(line, {
          x: x + 4, y: top - 12 - lineIndex * lineHeight, size: fontSize, font,
        }));
      });
      top -= rowHeight;
    }
    const header = rows[0].map(cell => wrapCell(cell, bold, cellWidth - 8, fontSize));
    const heightFor = lines => Math.max(...lines.map(cell => cell.length)) * lineHeight + 8;
    const headerHeight = heightFor(header);
    if (headerHeight > height - 2 * margin - 24) throw Error("The CSV header is too tall to fit.");
    nextSheet();
    drawRow(header, headerHeight, bold, true);
    for (const row of rows.slice(1)) {
      const lines = row.map(cell => wrapCell(cell, regular, cellWidth - 8, fontSize));
      const rowHeight = heightFor(lines);
      if (rowHeight > height - 2 * margin - headerHeight) throw Error("A CSV row is too tall to fit on one sheet.");
      if (top - rowHeight < margin) {
        nextSheet();
        drawRow(header, headerHeight, bold, true);
      }
      drawRow(lines, rowHeight, regular, false);
    }
    return doc.save();
  }

  async function imageCanvas(file) {
    if (!file) throw Error("Select a JPG or PNG image.");
    const bitmap = await createImageBitmap(file);
    try {
      const factor = Math.min(1, 4096 / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * factor));
      canvas.height = Math.max(1, Math.round(bitmap.height * factor));
      canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      return canvas;
    } finally {
      bitmap.close();
    }
  }

  const handlers = {
    async "expand-pdf-margins"(_, { ensurePdf, renderToCanvas, value, pdfResult }) {
      const margin = count(value("paperMargin"), 1, 288);
      return withPdf(await ensurePdf(), async source => {
        const doc = await pdf();
        for (let number = 1; number <= source.numPages; number++) {
          const page = await source.getPage(number);
          const { width, height } = page.getViewport({ scale: 1 });
          const canvas = await renderToCanvas(page, 1.6);
          const image = await doc.embedPng(dataUrlToUint8Array(canvas.toDataURL("image/png")));
          doc.addPage([width + margin * 2, height + margin * 2])
            .drawImage(image, { x: margin, y: margin, width, height });
        }
        return pdfResult(await doc.save(), "expanded-margins.pdf");
      });
    },

    async "pad-pdf-page-count"(_, { ensurePdf, value, pdfResult }) {
      const source = await load(ensurePdf);
      const multiple = count(value("paperMultiple"), 2, 32);
      const existing = source.getPageCount();
      if (!existing) throw Error("The PDF has no pages.");
      const last = source.getPage(existing - 1);
      const missing = (multiple - existing % multiple) % multiple;
      for (let index = 0; index < missing; index++) {
        const { width, height } = last.getSize();
        const page = source.addPage([width, height]);
        page.setMediaBox(...Object.values(last.getMediaBox()));
        page.setCropBox(...Object.values(last.getCropBox()));
        page.setRotation(last.getRotation());
      }
      return pdfResult(await source.save(), "padded.pdf", `Added ${missing} blank page(s).`);
    },

    async "group-pdf-orientation"(_, { ensurePdf }) {
      const bytes = await ensurePdf();
      const groups = await withPdf(bytes, async source => {
        const result = new Map();
        for (let index = 0; index < source.numPages; index++) {
          const { width, height } = (await source.getPage(index + 1)).getViewport({ scale: 1 });
          const key = width === height ? "square.pdf" : width > height ? "landscape.pdf" : "portrait.pdf";
          if (!result.has(key)) result.set(key, []);
          result.get(key).push(index);
        }
        return result;
      });
      return pdfArchive(await load(async () => bytes), groups, "page-orientations.zip");
    },

    async "split-pdf-batches"(_, { ensurePdf, value }) {
      const source = await load(ensurePdf);
      const size = count(value("paperBatch"), 1, 10000);
      const indexes = source.getPageIndices();
      const groups = new Map();
      for (let index = 0; index < indexes.length; index += size) {
        const batch = indexes.slice(index, index + size);
        groups.set(`pages-${index + 1}-${batch.at(-1) + 1}.pdf`, batch);
      }
      return pdfArchive(source, groups, "page-batches.zip");
    },

    async "split-pdf-bookmarks"(_, { ensurePdf }) {
      const bytes = await ensurePdf();
      const starts = await withPdf(bytes, async source => {
        const result = new Set([0]);
        let found = false;
        for (const item of await source.getOutline() || []) {
          if (!item.dest) continue;
          const dest = typeof item.dest === "string" ? await source.getDestination(item.dest) : item.dest;
          if (!Array.isArray(dest) || dest[0] == null) continue;
          let index;
          try { index = Number.isInteger(dest[0]) ? dest[0] : await source.getPageIndex(dest[0]); } catch { continue; }
          if (index < 0 || index >= source.numPages) continue;
          result.add(index);
          found = true;
        }
        if (!found) throw Error("No top-level bookmarks point to pages in this PDF.");
        return [...result].sort((a, b) => a - b);
      });
      const source = await load(async () => bytes);
      const indexes = source.getPageIndices();
      const groups = new Map(starts.map((start, index) => [
        `section-${index + 1}.pdf`, indexes.slice(start, starts[index + 1]),
      ]));
      return pdfArchive(source, groups, "bookmark-sections.zip");
    },

    async "reset-pdf-form"(_, { ensurePdf, pdfResult }) {
      const source = await load(ensurePdf);
      const form = source.getForm();
      let cleared = 0;
      for (const field of form.getFields()) {
        if (field.isReadOnly()) continue;
        if (typeof field.setText === "function") field.setText(undefined);
        else if (typeof field.uncheck === "function") field.uncheck();
        else if (typeof field.clear === "function") field.clear();
        else continue;
        cleared++;
      }
      if (!cleared) throw Error("No supported editable form fields were found.");
      return pdfResult(await source.save(), "cleared-form.pdf", `Cleared ${cleared} field(s).`);
    },

    async "overlay-pdf-letterhead"(_, { files, renderToCanvas, pdfResult }) {
      if (files.length !== 2) throw Error("Select exactly two PDFs, with the letterhead PDF second.");
      const [source, background] = await Promise.all(files.map(async file => new Uint8Array(await file.arrayBuffer())));
      const doc = await pdf();
      const stationery = await withPdf(background, async template => {
        const base = await template.getPage(1);
        const canvas = await renderToCanvas(base, 1.5);
        return doc.embedPng(dataUrlToUint8Array(canvas.toDataURL("image/png")));
      });
      await withPdf(source, async input => {
        for (let number = 1; number <= input.numPages; number++) {
          const item = await input.getPage(number);
          const { width, height } = item.getViewport({ scale: 1 });
          const page = doc.addPage([width, height]);
          const scaled = stationery.scale(Math.min(width / stationery.width, height / stationery.height));
          page.drawImage(stationery, { ...scaled, x: (width - scaled.width) / 2, y: (height - scaled.height) / 2, opacity: 0.25 });
          const overlay = document.createElement("canvas");
          const viewport = item.getViewport({ scale: Math.min(1.6, 4096 / Math.max(width, height)) });
          overlay.width = Math.max(1, Math.ceil(viewport.width));
          overlay.height = Math.max(1, Math.ceil(viewport.height));
          // A transparent page background lets stationery show through unpainted regions.
          await item.render({ canvas: overlay, canvasContext: overlay.getContext("2d"), viewport, background: "rgba(0,0,0,0)" }).promise;
          const image = await doc.embedPng(dataUrlToUint8Array(overlay.toDataURL("image/png")));
          page.drawImage(image, { x: 0, y: 0, width, height });
        }
      });
      return pdfResult(await doc.save(), "letterhead.pdf");
    },

    "lined-paper-pdf": renderPaper,
    "graph-paper-pdf": renderPaper,

    async "csv-to-pdf"(_, { files, pdfResult }) {
      return pdfResult(await csvToPdf(files[0]), "csv-table.pdf");
    },

    async "image-to-webp"(_, { files, value, textResult }) {
      const canvas = await imageCanvas(files[0]);
      const quality = count(value("photoQuality"), 1, 100) / 100;
      const data = canvas.toDataURL("image/webp", quality);
      if (!data.startsWith("data:image/webp;")) throw Error("This browser does not export WebP.");
      return {
        ...textResult(`${canvas.width} × ${canvas.height} pixels`, "image.webp", "image/webp"),
        downloadBytes: dataUrlToUint8Array(data),
      };
    },

    async "photo-grid-pdf"(_, { files, pdfResult }) {
      if (!files.length) throw Error("Select at least one JPG or PNG.");
      const doc = await pdf();
      const width = 595.28;
      const height = 841.89;
      const margin = 30;
      const gutter = 14;
      const cellWidth = (width - margin * 2 - gutter) / 2;
      const cellHeight = (height - margin * 2 - gutter * 2) / 3;
      let page;
      for (const [index, file] of files.entries()) {
        const slot = index % 6;
        if (slot === 0) page = doc.addPage([width, height]);
        const canvas = await imageCanvas(file);
        const image = await doc.embedPng(dataUrlToUint8Array(canvas.toDataURL("image/png")));
        const size = image.scale(Math.min(cellWidth / image.width, cellHeight / image.height));
        const x = margin + (slot % 2) * (cellWidth + gutter) + (cellWidth - size.width) / 2;
        const y = height - margin - Math.floor(slot / 2) * (cellHeight + gutter) - (cellHeight + size.height) / 2;
        page.drawImage(image, { ...size, x, y });
      }
      return pdfResult(await doc.save(), "photo-grid.pdf");
    },
  };

  window.PDFFunPrint = { handlers, options };
})();
