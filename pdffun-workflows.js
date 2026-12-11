(function () {
  "use strict";

  const { withPdf, dataUrlToUint8Array, sanitizeWinAnsi, extractPagesTextFromBytes } = window.PDFFun;
  const create = () => window.PDFLib.PDFDocument.create();
  const load = async ensurePdf => window.PDFLib.PDFDocument.load(await ensurePdf(), { updateMetadata: false });
  const pngBytes = canvas => dataUrlToUint8Array(canvas.toDataURL("image/png"));
  const fileBytes = async file => new Uint8Array(await file.arrayBuffer());
  const textarea = (id, label, text) => `<label>${label}<textarea id="${id}" rows="5">${text}</textarea></label>`;
  const options = {
    "find-pdf-text": '<label>Search phrase<input id="workflowQuery" value="Sample page"></label>',
    "highlight-pdf-text": '<label>Phrase within a text run<input id="workflowQuery" value="Sample page"></label>',
    "add-pdf-bookmarks": textarea("workflowBookmarks", "One bookmark per line as page | title", "1 | Introduction\n2 | Details"),
    "make-pdf-form": textarea("workflowFields", "One field per line as text or checkbox | label", "text | Full name\ntext | Email\ncheckbox | Confirm details"),
    "calendar-pdf": '<label>Calendar month<input id="workflowMonth" type="month" value="2026-12"></label>',
    "address-labels-pdf": textarea("workflowAddresses", "One label per line, with | between address lines",
      "Taylor Morgan | 24 Maple Street | Portland, OR 97201\nCasey Lee | 8 Oak Avenue | Seattle, WA 98101"),
  };

  function canvasOf(width, height, white = false) {
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.ceil(width));
    canvas.height = Math.max(1, Math.ceil(height));
    if (white) {
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    return canvas;
  }

  async function requirePair(files, message) {
    if (files.length !== 2) throw Error(message);
    return Promise.all(files.map(fileBytes));
  }

  function readQuery(value) {
    const query = value("workflowQuery").trim();
    if (!query) throw Error("Enter a search phrase.");
    return query.toLowerCase();
  }

  function csv(textResult, rows, filename) {
    const escaped = cell => {
      const string = String(cell);
      const neutral = /^[\u0000-\u0020]*[=+@-]|^[\t\r\n]/.test(string) ? "'" + string : string;
      return '"' + neutral.replaceAll('"', '""') + '"';
    };
    return textResult(rows.map(row => row.map(escaped).join(",")).join("\r\n"), filename, "text/csv");
  }

  async function sectionArchive(source, sections) {
    const zip = new window.JSZip();
    for (const [index, indexes] of sections.entries()) {
      const output = await create();
      const pages = await output.copyPages(source, indexes);
      pages.forEach(page => output.addPage(page));
      zip.file(`section-${index + 1}.pdf`, await output.save());
    }
    return {
      filename: "scan-sections.zip", mime: "application/zip",
      textPreview: `${sections.length} section(s)`,
      downloadBytes: await zip.generateAsync({ type: "uint8array" }),
    };
  }

  function hasVisibleInk(canvas) {
    const pixels = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data;
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i + 3] && Math.min(pixels[i], pixels[i + 1], pixels[i + 2]) < 248) return true;
    }
    return false;
  }

  const handlers = {
    async "compare-pdf-visually"(_, { files, renderToCanvas, textResult }) {
      const [before, after] = await requirePair(files, "Select the original PDF first, then the revised PDF.");
      return withPdf(before, original => withPdf(after, async revised => {
        const zip = new window.JSZip();
        const summary = ["page,status,changed_pixels"];
        for (let number = 1; number <= Math.max(original.numPages, revised.numPages); number++) {
          if (number > original.numPages || number > revised.numPages) {
            summary.push(`${number},${number > original.numPages ? "added" : "removed"},`);
            continue;
          }
          const [a, b] = await Promise.all([original.getPage(number), revised.getPage(number)]);
          const [first, second] = await Promise.all([renderToCanvas(a, 1), renderToCanvas(b, 1)]);
          const width = Math.max(first.width, second.width);
          const height = Math.max(first.height, second.height);
          const read = source => {
            const canvas = canvasOf(width, height, true);
            const ctx = canvas.getContext("2d");
            ctx.drawImage(source, 0, 0);
            return ctx.getImageData(0, 0, width, height);
          };
          const left = read(first);
          const right = read(second);
          const canvas = canvasOf(width, height, true);
          let changes = 0;
          for (let index = 0; index < left.data.length; index += 4) {
            const changed = [0, 1, 2].some(channel => Math.abs(left.data[index + channel] - right.data[index + channel]) > 24);
            changes += Number(changed);
            if (changed) {
              right.data[index] = 223;
              right.data[index + 1] = 35;
              right.data[index + 2] = 86;
            } else {
              for (let channel = 0; channel < 3; channel++) {
                right.data[index + channel] = Math.round(right.data[index + channel] * 0.22 + 199);
              }
            }
          }
          const resized = first.width !== second.width || first.height !== second.height;
          summary.push(`${number},${resized ? "size-changed" : changes ? "changed" : "unchanged"},${changes}`);
          if (changes || resized) {
            canvas.getContext("2d").putImageData(right, 0, 0);
            zip.file(`diff-page-${number}.png`, pngBytes(canvas));
          }
        }
        const report = summary.join("\n");
        zip.file("summary.csv", report);
        return { ...textResult(report, "visual-comparison.zip", "application/zip"),
          downloadBytes: await zip.generateAsync({ type: "uint8array" }) };
      }));
    },

    async "stack-pdf-pages-image"(_, { ensurePdf, renderToCanvas, textResult }) {
      return withPdf(await ensurePdf(), async source => {
        if (source.numPages > 30) throw Error("Choose a PDF with no more than 30 pages.");
        const pages = [];
        let width = 0;
        let height = 0;
        for (let number = 1; number <= source.numPages; number++) {
          const dimensions = (await source.getPage(number)).getViewport({ scale: 1 });
          pages.push(dimensions);
          width = Math.max(width, dimensions.width);
          height += dimensions.height;
        }
        const scale = Math.min(1.5, 13000 / height, 3000 / width, Math.sqrt(24000000 / (width * height)));
        const output = canvasOf(width * scale, height * scale + (pages.length - 1) * 6 + pages.length, true);
        const context = output.getContext("2d");
        let y = 0;
        for (let index = 0; index < pages.length; index++) {
          const image = await renderToCanvas(await source.getPage(index + 1), scale);
          context.drawImage(image, Math.floor((output.width - image.width) / 2), y);
          y += image.height + 6;
        }
        return { ...textResult(`${pages.length} pages in one image.`, "stacked-pages.png", "image/png"), downloadBytes: pngBytes(output) };
      });
    },

    async "split-pdf-spreads"(_, { ensurePdf, renderToCanvas, pdfResult }) {
      return withPdf(await ensurePdf(), async source => {
        const doc = await create();
        for (let number = 1; number <= source.numPages; number++) {
          const page = await source.getPage(number);
          const { width, height } = page.getViewport({ scale: 1 });
          const image = await renderToCanvas(page, 1.7);
          const midpoint = Math.floor(image.width / 2);
          if (!midpoint) throw Error("A page is too narrow to split.");
          for (const [start, pixels] of [[0, midpoint], [midpoint, image.width - midpoint]]) {
            const half = canvasOf(pixels, image.height, true);
            half.getContext("2d").drawImage(image, start, 0, pixels, image.height, 0, 0, pixels, image.height);
            const embedded = await doc.embedPng(pngBytes(half));
            doc.addPage([width / 2, height]).drawImage(embedded, { x: 0, y: 0, width: width / 2, height });
          }
        }
        return pdfResult(await doc.save(), "split-spreads.pdf");
      });
    },

    async "find-pdf-text"(_, { ensurePdf, value, textResult }) {
      const query = readQuery(value);
      const pages = await extractPagesTextFromBytes(await ensurePdf());
      const rows = [["page", "matched_text", "context"]];
      for (const { pageNum, text } of pages) {
        const lower = text.toLowerCase();
        let index = lower.indexOf(query);
        while (index !== -1) {
          const end = index + query.length;
          rows.push([pageNum, text.slice(index, end), text.slice(Math.max(0, index - 40), end + 40)]);
          index = lower.indexOf(query, end);
        }
      }
      return csv(textResult, rows, "text-matches.csv");
    },

    async "image-only-pdf-pages"(_, { ensurePdf, textResult }) {
      return withPdf(await ensurePdf(), async source => {
        const rows = [["page", "selectable_text", "image_operations", "ocr_candidate"]];
        const ops = window.pdfjsLib.OPS;
        const images = new Set([ops.paintImageXObject, ops.paintInlineImageXObject, ops.paintInlineImageXObjectGroup,
          ops.paintImageXObjectRepeat, ops.paintImageMaskXObject, ops.paintImageMaskXObjectGroup, ops.paintImageMaskXObjectRepeat].filter(Number.isInteger));
        for (let number = 1; number <= source.numPages; number++) {
          const page = await source.getPage(number);
          const content = await page.getTextContent();
          const text = content.items.some(item => item.str?.trim());
          const { fnArray } = await page.getOperatorList();
          const count = fnArray.filter(op => images.has(op)).length;
          rows.push([number, text ? "yes" : "no", count, !text && count ? "yes" : "no"]);
        }
        return csv(textResult, rows, "ocr-candidates.csv");
      });
    },

    async "assemble-duplex-pdf"(_, { files, pdfResult }) {
      const inputs = await requirePair(files, "Select the front scans first, then the reversed back scans.");
      const [fronts, backs] = await Promise.all(inputs.map(bytes => window.PDFLib.PDFDocument.load(bytes)));
      const count = fronts.getPageCount();
      const backCount = backs.getPageCount();
      if (backCount !== count && backCount !== count - 1) throw Error("Use an equal number of backs or omit only the last sheet’s back.");
      const output = await create();
      const frontPages = await output.copyPages(fronts, fronts.getPageIndices());
      const backPages = await output.copyPages(backs, backs.getPageIndices().reverse());
      frontPages.forEach((page, index) => {
        output.addPage(page);
        if (backPages[index]) output.addPage(backPages[index]);
      });
      return pdfResult(await output.save(), "duplex-scans.pdf");
    },

    async "split-pdf-blank-separators"(_, { ensurePdf, renderToCanvas }) {
      const bytes = await ensurePdf();
      const sections = await withPdf(bytes, async source => {
        const groups = [];
        let active = [];
        for (let number = 1; number <= source.numPages; number++) {
          const page = await source.getPage(number);
          if (hasVisibleInk(await renderToCanvas(page, 1))) active.push(number - 1);
          else if (active.length) {
            groups.push(active);
            active = [];
          }
        }
        if (active.length) groups.push(active);
        if (!groups.length) throw Error("No visibly nonblank pages were found.");
        return groups;
      });
      return sectionArchive(await load(async () => bytes), sections);
    },

    async "stamp-pdf-image"(_, { ensurePdf, files, pdfResult }) {
      if (files.length !== 2) throw Error("Select a base PDF first, then one JPG or PNG image.");
      const source = await load(ensurePdf);
      const imageFile = files[1];
      const bytes = await fileBytes(imageFile);
      const png = bytes[0] === 137 && bytes[1] === 80 && bytes[2] === 78 && bytes[3] === 71;
      const jpg = bytes[0] === 255 && bytes[1] === 216;
      if (!png && !jpg) throw Error("The second file must be a valid PNG or JPEG.");
      const image = await (png ? source.embedPng(bytes) : source.embedJpg(bytes));
      for (const page of source.getPages()) {
        const bounds = page.getCropBox();
        const margin = Math.min(18, bounds.width / 10, bounds.height / 10);
        const size = image.scale(Math.min(bounds.width * 0.22 / image.width, bounds.height * 0.14 / image.height));
        page.drawImage(image, { ...size, x: bounds.x + bounds.width - size.width - margin, y: bounds.y + margin });
      }
      return pdfResult(await source.save(), "image-stamped.pdf");
    },

    async "add-pdf-bookmarks"(_, { ensurePdf, value, pdfResult }) {
      const doc = await load(ensurePdf);
      const { PDFName, PDFHexString, PDFNumber } = window.PDFLib;
      const pages = doc.getPages();
      const rows = value("workflowBookmarks").split(/\r?\n/).filter(line => line.trim()).map(line => {
        const match = line.match(/^\s*(\d+)\s*\|\s*(\S.*)$/);
        const number = Number(match?.[1]);
        if (!match || number < 1 || number > pages.length) throw Error(`Use page | title with page numbers 1 to ${pages.length}.`);
        return [number - 1, match[2].trim()];
      });
      if (!rows.length || rows.length > 200) throw Error("Enter between 1 and 200 bookmarks.");
      const root = doc.context.register(doc.context.obj({ Type: PDFName.of("Outlines"), Count: PDFNumber.of(rows.length) }));
      const refs = rows.map(([index, title]) => doc.context.register(doc.context.obj({
        Title: PDFHexString.fromText(title), Parent: root, Dest: [pages[index].ref, PDFName.of("Fit")],
      })));
      refs.forEach((ref, index) => {
        const entry = doc.context.lookup(ref);
        if (index) entry.set(PDFName.of("Prev"), refs[index - 1]);
        if (index + 1 < refs.length) entry.set(PDFName.of("Next"), refs[index + 1]);
      });
      const tree = doc.context.lookup(root);
      tree.set(PDFName.of("First"), refs[0]);
      tree.set(PDFName.of("Last"), refs.at(-1));
      doc.catalog.set(PDFName.of("Outlines"), root);
      return pdfResult(await doc.save(), "bookmarked.pdf");
    },

    async "make-pdf-form"(_, { value, pdfResult }) {
      const doc = await create();
      const { StandardFonts } = window.PDFLib;
      const font = await doc.embedFont(StandardFonts.Helvetica);
      const form = doc.getForm();
      const lines = value("workflowFields").split(/\r?\n/).filter(line => line.trim());
      if (!lines.length || lines.length > 24) throw Error("Enter between 1 and 24 fields.");
      let page;
      for (const [index, line] of lines.entries()) {
        const match = line.match(/^\s*(text|checkbox)\s*\|\s*(\S.*)$/i);
        const label = match ? sanitizeWinAnsi(match[2]).trim() : "";
        if (!match || !label || font.widthOfTextAtSize(label, 12) > 460) throw Error("Use text | label or checkbox | label, with short printable labels.");
        const row = index % 12;
        if (!row) page = doc.addPage([612, 792]);
        const y = 730 - row * 57;
        const fieldName = `field_${index + 1}`;
        if (match[1].toLowerCase() === "text") {
          page.drawText(label, { x: 54, y, size: 12, font });
          form.createTextField(fieldName).addToPage(page, { x: 54, y: y - 30, width: 460, height: 23, font });
        } else {
          form.createCheckBox(fieldName).addToPage(page, { x: 54, y: y - 5, width: 17, height: 17 });
          page.drawText(label, { x: 82, y, size: 12, font });
        }
      }
      return pdfResult(await doc.save(), "fillable-form.pdf");
    },

    async "calendar-pdf"(_, { value, pdfResult }) {
      const match = value("workflowMonth").match(/^(\d{4})-(0[1-9]|1[0-2])$/);
      const year = Number(match?.[1]);
      if (!match || year < 1900 || year > 2200) throw Error("Choose a month between 1900 and 2200.");
      const month = Number(match[2]) - 1;
      const date = new Date(Date.UTC(year, month, 1));
      const doc = await create();
      const { StandardFonts, rgb } = window.PDFLib;
      const font = await doc.embedFont(StandardFonts.Helvetica);
      const page = doc.addPage([842, 595]);
      page.drawText(new Intl.DateTimeFormat("en", { month: "long", year: "numeric", timeZone: "UTC" }).format(date),
        { x: 35, y: 545, size: 24, font });
      const width = 110;
      const height = 67;
      const offset = (date.getUTCDay() + 6) % 7;
      const days = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
      const rows = Math.ceil((offset + days) / 7);
      ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].forEach((day, column) =>
        page.drawText(day, { x: 44 + column * width, y: 505, size: 11, font }));
      for (let cell = 0; cell < rows * 7; cell++) {
        const x = 35 + (cell % 7) * width;
        const y = 492 - (Math.floor(cell / 7) + 1) * height;
        page.drawRectangle({ x, y, width, height, borderWidth: 0.55, borderColor: rgb(0.6, 0.65, 0.72) });
        const number = cell - offset + 1;
        if (number >= 1 && number <= days) page.drawText(String(number), { x: x + 9, y: y + 49, size: 13, font });
      }
      return pdfResult(await doc.save(), `calendar-${match[0]}.pdf`);
    },

    async "address-labels-pdf"(_, { value, pdfResult }) {
      const doc = await create();
      const { StandardFonts, rgb } = window.PDFLib;
      const font = await doc.embedFont(StandardFonts.Helvetica);
      const addresses = value("workflowAddresses").split(/\r?\n/).filter(line => line.trim());
      if (!addresses.length || addresses.length > 180) throw Error("Enter between 1 and 180 addresses.");
      let page;
      for (const [index, entry] of addresses.entries()) {
        const slot = index % 18;
        if (!slot) page = doc.addPage([612, 792]);
        const x = 31 + (slot % 2) * 275;
        const y = 680 - Math.floor(slot / 2) * 80;
        const lines = entry.split("|").map(line => sanitizeWinAnsi(line).trim()).filter(Boolean);
        if (!lines.length || lines.length > 5 || lines.some(line => font.widthOfTextAtSize(line, 10) > 241)) {
          throw Error(`Address ${index + 1} needs 1 to 5 short printable lines.`);
        }
        page.drawRectangle({ x, y, width: 275, height: 80, borderWidth: 0.4, borderColor: rgb(0.68, 0.72, 0.78) });
        lines.forEach((line, row) => page.drawText(line, { x: x + 12, y: y + 62 - row * 12, size: 10, font }));
      }
      return pdfResult(await doc.save(), "address-labels.pdf");
    },

    async "highlight-pdf-text"(_, { ensurePdf, value, pdfResult }) {
      const query = readQuery(value);
      const bytes = await ensurePdf();
      const output = await load(async () => bytes);
      const { rgb, degrees } = window.PDFLib;
      let matches = 0;
      await withPdf(bytes, async source => {
        for (let index = 0; index < source.numPages; index++) {
          const page = await source.getPage(index + 1);
          const content = await page.getTextContent();
          for (const item of content.items) {
            if (!item.str?.toLowerCase().includes(query) || item.width <= 0 || !item.transform || item.dir === "ttb") continue;
            const [a, b, c, d, x, y] = item.transform;
            const height = Math.hypot(c, d);
            if (height <= 0) continue;
            const angle = Math.atan2(b, a);
            output.getPage(index).drawRectangle({ x: x + Math.sin(angle) * height * 0.18,
              y: y - Math.cos(angle) * height * 0.18, width: item.width, height: height * 1.1,
              rotate: degrees(angle * 180 / Math.PI), color: rgb(1, 0.84, 0.12), opacity: 0.34 });
            matches++;
          }
        }
      });
      if (!matches) throw Error("No matching selectable text runs found.");
      return pdfResult(await output.save(), "highlighted.pdf", `Highlighted ${matches} text run(s).`);
    },
  };

  async function sampleImage() {
    const canvas = canvasOf(140, 75);
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#563bd9";
    ctx.fillRect(0, 0, 140, 75);
    ctx.font = "22px sans-serif";
    ctx.fillStyle = "#fff";
    ctx.fillText("Sample", 20, 44);
    return new File([pngBytes(canvas)], "sample-stamp.png", { type: "image/png" });
  }

  async function sampleWithImage(bytes) {
    const doc = await window.PDFLib.PDFDocument.load(bytes);
    const picture = await sampleImage();
    const emblem = await doc.embedPng(await picture.arrayBuffer());
    doc.getPage(0).drawImage(emblem, { x: 35, y: 225, width: 140, height: 75 });
    doc.addPage([480, 620]).drawImage(emblem, { x: 35, y: 225, width: 140, height: 75 });
    return doc.save();
  }

  window.PDFFunWorkflows = { handlers, options, sampleImage, sampleWithImage };
})();
