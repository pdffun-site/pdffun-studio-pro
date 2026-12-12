/**
 * PDFFun Studio Pro — Workspace Interaction & Tool Runner App
 */
(function (window, document) {
  "use strict";

  const { TOOLS, state, showToast, cloneBytes, sanitizeWinAnsi, dataUrlToUint8Array, formatBytes,
    createTextPdf, createSampleMultiPagePdf, extractPagesTextFromBytes, extractSmartSummary, openPdf, withPdf } = window.PDFFun;
  const byId = id => document.getElementById(id);
  const value = (id, fallback = "") => byId(id)?.value ?? fallback;
  const pdfResult = (bytes, filename, note) => ({ bytes, filename, note, mime: "application/pdf" });
  const textResult = (text, filename, mime = "text/plain") => ({
    downloadBytes: new TextEncoder().encode(text), textPreview: text, filename, mime,
  });
  const libraries = new Map();
  let busy = false;
  let toolDependencies;
  let previewTask;
  let renderQueue = Promise.resolve();
  let previewRevision = 0;

  function loadLibrary(src, globalName) {
    if (!libraries.has(src)) {
      const pending = new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = src;
        script.onload = () => window[globalName] ? resolve(window[globalName]) : reject(Error("Library unavailable."));
        script.onerror = () => reject(Error("Tool library could not load. Reload the page."));
        document.head.append(script);
      });
      libraries.set(src, pending);
      pending.catch(() => libraries.delete(src));
    }
    return libraries.get(src);
  }

  function loadToolDependencies() {
    if (!toolDependencies) {
      toolDependencies = Promise.all([
        loadLibrary("/vendor/libraries.js", "PDFLib"),
        import("/pdf-renderer.js"),
      ]).catch(error => {
        toolDependencies = undefined;
        throw error;
      });
    }
    return toolDependencies;
  }

  function parsePageSelection(input, total) {
    const selection = input.trim().toLowerCase();
    if (selection === "odd" || selection === "even") {
      const parity = selection === "odd" ? 0 : 1;
      const pages = Array.from({ length: total }, (_, index) => index).filter(index => index % 2 === parity);
      if (pages.length) return pages;
      throw Error("No pages match that selection.");
    }

    return selection.split(",").flatMap(part => {
      const match = part.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/);
      const start = Number(match?.[1]);
      const end = Number(match?.[2] ?? start);
      if (!match || start < 1 || end > total || end < start) {
        throw Error(`Enter page numbers or ranges from 1 to ${total}.`);
      }
      return Array.from({ length: end - start + 1 }, (_, offset) => start - 1 + offset);
    });
  }

  function exportCanvas(page, scale) {
    const raw = page.getViewport({ scale });
    const limit = Math.min(1, 4096 / Math.max(raw.width, raw.height));
    const viewport = page.getViewport({ scale: scale * limit });
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.ceil(viewport.width));
    canvas.height = Math.max(1, Math.ceil(viewport.height));
    return { canvas, viewport, context: canvas.getContext("2d") };
  }

  async function renderToCanvas(page, scale) {
    const { canvas, viewport, context } = exportCanvas(page, scale);
    await page.render({ canvas, canvasContext: context, viewport }).promise;
    return canvas;
  }

  // Render Tool Options
  function renderToolOptions(toolId) {
    const box = document.getElementById("toolOptionsContainer");
    if (!box) return;

    const map = {
      "rotate-pdf": `<label class="block text-xs font-bold"><span data-i18n="rotationAngle"></span><input id="optExtra" class="w-full border rounded p-2" value="90" /></label>`,
      "organize-pdf": `<label class="block text-xs font-bold"><span data-i18n="organizePageOrder"></span><input id="optExtra" class="w-full border rounded p-2" value="1" /></label>`,
      "crop-pdf": `<label class="block text-xs font-bold"><span data-i18n="cropMargin"></span><input id="optExtra" class="w-full border rounded p-2" value="20" /></label>`,
      "add-watermark": `<label class="block text-xs font-bold">Watermark text<input id="optExtra" class="w-full border rounded p-2" value="CONFIDENTIAL" /></label>`,
      "edit-pdf": `<label class="block text-xs font-bold">Text to add to first page<input id="optExtra" class="w-full border rounded p-2" value="Note" /></label>`,
      "visual-page-deleter": `<label class="block text-xs font-bold">Page numbers to remove, comma separated<input id="optExtra" class="w-full border rounded p-2" value="1" /></label>`,
      "resize-pdf": `<label class="block text-xs font-bold">Page size (A4 or Letter)<input id="optExtra" class="w-full border rounded p-2" value="A4" /></label>`,
      "bates-numbering": `<label class="block text-xs font-bold">Prefix<input id="optExtra" class="w-full border rounded p-2" value="DOC-" /></label>`,
      "add-header-footer": `<label class="block text-xs font-bold">Header text<input id="optExtra" class="w-full border rounded p-2" value="Document" /></label>`,
      "page-numbers": `<label class="block">Position <select id="optExtra"><option value="bottom-center">Bottom center</option><option value="bottom-right">Bottom right</option><option value="top-right">Top right</option></select></label>`,
      "pdf-to-png": `<label class="block">Page number <input id="optExtra" type="number" min="1" value="1"></label>`,
      "merge-pdf": `<label class="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer"><input id="optMergeSep" type="checkbox" class="rounded text-rose-600" /> <span data-i18n="mergeSeparator"></span></label>`,
      "split-pdf": `<div><label for="optSplitRange" class="block text-xs font-bold text-slate-700 mb-1" data-i18n="splitPageRange"></label><input id="optSplitRange" type="text" value="1-2" class="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold" /></div>`,
      "barcode-generator": `
        <div class="space-y-3">
          <div>
            <label for="optBarcodeType" class="block text-xs font-bold text-slate-700 mb-1">Barcode / Code Type</label>
            <select id="optBarcodeType" class="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold">
              <option value="CODE128">Code 128 (Standard Logistics & Inventory)</option>
              <option value="EAN13">EAN-13 / Retail Barcode</option>
              <option value="QR">2D QR Code (URL or Text)</option>
            </select>
          </div>
          <div>
            <label for="optBarcodeVal" class="block text-xs font-bold text-slate-700 mb-1">Data / Value (Number or URL)</label>
            <input id="optBarcodeVal" type="text" value="PDFFUN-786012" class="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono font-bold" />
          </div>
          <div>
            <label for="optBarcodeSheet" class="block text-xs font-bold text-slate-700 mb-1">Sheet Format</label>
            <select id="optBarcodeSheet" class="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs">
              <option value="sheet">Printable Multi-Label Sheet (2×4 Grid on A4)</option>
              <option value="single">Single Large Centered Label</option>
            </select>
          </div>
        </div>`,
      "compress-target": `
        <div class="space-y-3">
          <div>
            <label for="optTargetKb" class="block text-xs font-bold text-slate-700 mb-1">Target File Size Limit (Job / Visa Portals)</label>
            <select id="optTargetKb" class="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold">
              <option value="200">Under 200 KB (Govt FPSC, PPSC, Visa DS-160 Standard)</option>
              <option value="100">Under 100 KB (Strict Portal & Form Uploads)</option>
              <option value="500">Under 500 KB (Standard Email Friendly)</option>
            </select>
          </div>
          <div class="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-800 flex items-center gap-2">
            <span>⚡</span>
            <span>Intelligently resamples and balances DPI to attempt to reach your selected limit.</span>
          </div>
        </div>`,
      "invoice-generator": `
        <div class="space-y-3">
          <div class="grid grid-cols-2 gap-2">
            <div><label for="optInvNum" class="block text-xs font-bold text-slate-700 mb-1">Invoice #</label><input id="optInvNum" type="text" value="INV-001" class="w-full px-2.5 py-1.5 rounded-lg border text-xs" /></div>
            <div><label for="optInvDate" class="block text-xs font-bold text-slate-700 mb-1">Date</label><input id="optInvDate" type="date" value="${new Date().toLocaleDateString("en-CA")}" class="w-full px-2.5 py-1.5 rounded-lg border text-xs" /></div>
          </div>
          <div><label for="optInvClient" class="block text-xs font-bold text-slate-700 mb-1">Billed To (Client Name & Details)</label><input id="optInvClient" type="text" value="Apex Global Logistics • Dubai, UAE" class="w-full px-2.5 py-1.5 rounded-lg border text-xs" /></div>
          <div><label for="optInvItems" class="block text-xs font-bold text-slate-700 mb-1">Item Description & Amount (one per line, e.g. Design | 1200)</label><textarea id="optInvItems" rows="2" class="w-full px-2.5 py-1.5 rounded-lg border text-xs font-mono">Website Development & SEO | 1500\nCloud Server Configuration | 450</textarea></div>
          <div class="grid grid-cols-2 gap-2">
            <div><label for="optInvCur" class="block text-xs font-bold text-slate-700 mb-1">Currency</label><select id="optInvCur" class="w-full px-2 py-1.5 rounded-lg border text-xs"><option>USD ($)</option><option>PKR (Rs.)</option><option>AED (Dirham)</option><option>EUR (€)</option></select></div>
            <div><label for="optInvTax" class="block text-xs font-bold text-slate-700 mb-1">Tax / VAT %</label><input id="optInvTax" type="number" value="5" class="w-full px-2.5 py-1.5 rounded-lg border text-xs" /></div>
          </div>
        </div>`,
      "ocr-pdf": `
        <div class="space-y-3">
          <div>
            <label for="optOcrLang" class="block text-xs font-bold text-slate-700 mb-1">OCR Recognition Language</label>
            <select id="optOcrLang" class="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold">
              <option value="eng">English (Standard OCR)</option>
              <option value="spa">Spanish (Español)</option>
              <option value="fra">French (Français)</option>
              <option value="deu">German (Deutsch)</option>
              <option value="ara">Arabic (العربية)</option>
              <option value="urd">Urdu (اردو)</option>
            </select>
          </div>
          <div class="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-800 flex items-center gap-2">
            <span>👁️</span>
            <span>Reads digital text layers or runs Tesseract neural optical recognition directly on scanned images.</span>
          </div>
        </div>`,
    };

    box.innerHTML = map[toolId] || window.PDFFunPublishing.options[toolId] || window.PDFFunWorkflows.options[toolId] || window.PDFFunPrint.options[toolId] || window.PDFFunAdvanced.options[toolId] || window.PDFFunExtra?.options[toolId] || "";
    box.hidden = !box.innerHTML;
    window.PDFFunLocale.render(box);

  }

  // Active Tool Selector
  window.selectTool = async function selectTool(toolId) {
    const tool = TOOLS.find((t) => t.id === toolId) ;
    if (!tool) return;
    if (busy) return;
    state.activeToolId = tool.id;
    state.uploadedFiles = [];
    state.uploadedPdfBytes = null;
    state.outputBytes = null;
    state.outputBlob = null;
    state.previewPageNum = 1;

    const workspaceEl = document.getElementById("toolWorkspaceView");
    if (workspaceEl) {
      workspaceEl.classList.remove("hidden");
      workspaceEl.scrollIntoView({ behavior: "smooth" });
    }

    const titleEl = document.getElementById("activeToolTitle");
    const iconEl = document.getElementById("activeToolIcon");
    updateToolCopy(tool);
    if (iconEl) {
      iconEl.className = `w-12 h-12 rounded-2xl border flex items-center justify-center shrink-0 ${tool.accent}`;
      iconEl.innerHTML = window.hybridIcon(tool.id);
    }

    byId("fileDropZone").hidden = tool.input === "none";
    const inp = byId("primaryFileInput");
    if (inp) {
      inp.value = "";
      inp.accept = tool.accept || ".pdf";
      inp.multiple = !!tool.multiple;
    }

    const listEl = document.getElementById("uploadedFilesList");
    if (listEl) listEl.innerHTML = "";

    resetPreviewPanel();
    renderToolOptions(tool.id);

    const dlBtn = document.getElementById("downloadBtn");
    if (dlBtn) dlBtn.disabled = true;

    updateFavoriteButton();
    titleEl?.focus({ preventScroll: true });
    const status = document.getElementById("toolStatusText");
    if (status) status.textContent = tool.input === "none" ? "Set your options, then run the tool." : "Select files or try a sample.";
  };

  function resetPreviewPanel() {
    previewRevision++;
    state.currentRenderTask?.cancel();
    if (previewTask) void previewTask.destroy().catch(() => {});
    previewTask = null;
    state.previewDoc = null;
    state.previewPageNum = 1;
    state.previewTotalPages = 0;
    updatePreviewControls();

    const emptyState = document.getElementById("previewEmptyState");
    const canvas = document.getElementById("pdfPreviewCanvas");
    const textPreview = document.getElementById("textPreviewBox");
    const specialPanel = document.getElementById("interactiveSpecialPanel");

    if (emptyState) emptyState.classList.remove("hidden");
    if (canvas) canvas.classList.add("hidden");
    if (textPreview) textPreview.classList.add("hidden");
    if (specialPanel) {
      specialPanel.classList.add("hidden");
      specialPanel.innerHTML = "";
    }
  }

  function updateToolCopy(tool) {
    const locale = window.PDFFunLocale;
    const { text, lang } = locale.toolDescription(tool);
    byId("activeToolTitle").textContent = locale.toolName(tool);
    const description = byId("activeToolDesc");
    description.textContent = text;
    description.lang = lang;
  }

  function updateFavoriteButton() {
    const button = byId("favoriteTool");
    const saved = window.PDFFunHistory.isFavorite(state.activeToolId);
    button.setAttribute("aria-pressed", String(saved));
    button.textContent = window.PDFFunLocale.get(saved ? "favorited" : "favorite");
  }

  const activeTool = () => TOOLS.find(tool => tool.id === state.activeToolId);
  const isPdf = file => file.type === "application/pdf" || /\.pdf$/i.test(file.name);

  function clearResult() {
    state.outputBlob = null;
    state.outputBytes = null;
    byId("downloadBtn").disabled = true;
  }

  function setBusy(value) {
    busy = value;
    for (const id of ["selectDocument", "primaryFileInput", "sampleBtn", "processBtn"]) {
      byId(id).disabled = value;
    }
    byId("toolOptionsContainer").querySelectorAll("input, select, textarea").forEach(field => {
      field.disabled = value;
    });
    updatePreviewControls();
  }

  function reportError(error) {
    byId("toolStatusText").textContent = `Error: ${error.message || "Could not process the file."}`;
  }

  async function acceptFiles(files, showPreview = true) {
    const tool = activeTool();
    const selected = Array.from(files);
    if (!selected.length || tool.input === "none") return;
    if (!tool.multiple && selected.length > 1) throw Error("This tool accepts one file.");
    if (selected.some(file => !file.size)) throw Error("Remove empty files and try again.");
    const accepts = {
      text: file => /\.(txt|csv)$/i.test(file.name) || file.type.startsWith("text/"),
      image: file => /\.(jpe?g|png)$/i.test(file.name) || ["image/png", "image/jpeg"].includes(file.type),
      any: () => true,
      docx: file => /\.docx$/i.test(file.name) || file.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      pdf: isPdf,
    };
    if (!selected.every(accepts[tool.input || "pdf"])) throw Error(`Choose a supported file (${tool.accept}).`);
    resetPreviewPanel();
    clearResult();
    state.uploadedFiles = selected;
    state.uploadedPdfBytes = isPdf(selected[0]) ? new Uint8Array(await selected[0].arrayBuffer()) : null;
    const rows = selected.map(file => {
      const row = document.createElement("div");
      row.className = "uploaded-file";
      const name = document.createElement("span");
      const size = document.createElement("small");
      name.textContent = file.name;
      size.textContent = formatBytes(file.size);
      row.append(name, size);
      return row;
    });
    byId("uploadedFilesList").replaceChildren(...rows);
    byId("toolStatusText").textContent = `${selected.length} ${selected.length === 1 ? "file" : "files"} selected. Ready to run.`;
    if (showPreview && state.uploadedPdfBytes) {
      await loadPdfPreview(state.uploadedPdfBytes).catch(() => {
        byId("toolStatusText").textContent = "File selected. Input preview is unavailable.";
      });
    }
  }

  async function selectFiles(files) {
    if (busy || !files.length) return;
    setBusy(true);
    try {
      await loadToolDependencies();
      await acceptFiles(files);
    } catch (error) {
      reportError(error);
    } finally {
      setBusy(false);
    }
  }

  window.loadSampleForActiveTool = async function () {
    if (busy) return;
    setBusy(true);
    try {
      await loadToolDependencies();
      const tool = activeTool();
      if (tool.input !== "none") {
        let sample;
        if (tool.input === "image") {
          const canvas = document.createElement("canvas");
          canvas.width = 640;
          canvas.height = 420;
          const ctx = canvas.getContext("2d");
          ctx.fillStyle = "#26204b";
          ctx.fillRect(0, 0, 640, 420);
          ctx.fillStyle = "#fff";
          ctx.font = "36px system-ui";
          ctx.fillText("PDFFun sample photo", 55, 216);
          sample = new File([dataUrlToUint8Array(canvas.toDataURL("image/jpeg"))], "sample.jpg", { type: "image/jpeg" });
        } else if (tool.input === "text" || (tool.input === "any" && !["attach-pdf-files", "stamp-pdf-image"].includes(tool.id))) {
          sample = tool.id === "csv-to-pdf" ? new File(['Item,Count\n"Paper, white",12\n"Pencil ""Fine""",3'], "example.csv", { type: "text/csv" }) :
            new File(["PDFFun sample\nDesigned for local document workflows."], "sample.txt", { type: "text/plain" });
        } else {
          const form = ["flatten-pdf", "fill-pdf-form", "export-pdf-form-values", "reset-pdf-form"].includes(tool.id);
          let bytes = await createSampleMultiPagePdf(undefined, form);
          if (["group-pdf-orientation", "split-pdf-bookmarks", "extract-pdf-attachments", "remove-blank-pdf-pages", "split-pdf-blank-separators", "remove-pdf-links", "export-pdf-bookmarks"].includes(tool.id)) {
            bytes = await window.PDFFunAdvanced.sample(tool.id, bytes);
          }
          if (tool.id === "image-only-pdf-pages") bytes = await window.PDFFunWorkflows.sampleWithImage(bytes);
          const publishing = await window.PDFFunPublishing.sample(tool.id, bytes);
          sample = publishing ? new File([publishing.bytes], publishing.name, { type: publishing.type }) :
            new File([bytes], "sample.pdf", { type: "application/pdf" });
        }
        const second = tool.id === "stamp-pdf-image" ? await window.PDFFunWorkflows.sampleImage() :
          tool.id === "compare-pdf-visually" ? new File([await window.PDFFunWorkflows.sampleWithImage(await sample.arrayBuffer())], "revised.pdf", { type: "application/pdf" }) :
          tool.id === "attach-pdf-files" ? new File(["PDFFun sample attachment"], "sample.txt", { type: "text/plain" }) :
          tool.multiple ? new File([sample], "second-" + sample.name, { type: sample.type }) : null;
        await acceptFiles(second ? [sample, second] : [sample], false);
      }
      await runTool();
    } catch (error) {
      reportError(error);
    } finally {
      setBusy(false);
    }
  };

  async function createOcrWorker(language) {
    const tesseract = await loadLibrary("/vendor/ocr/tesseract.min.js", "Tesseract");
    const asset = path => new URL(`/vendor/ocr/${path}`, location.origin).href;
    return tesseract.createWorker(language, 1, {
      workerPath: asset("worker.min.js"),
      corePath: asset("core"),
      langPath: asset("lang"),
      workerBlobURL: false,
      logger(event) {
        if (event.status === "recognizing text") {
          byId("toolStatusText").textContent = `Recognizing text… ${Math.round(event.progress * 100)}%`;
        }
      },
    });
  }

  // Process tool options and downloaded output.

  async function processToolEngine(toolId) {
    if (!window.PDFLib) throw Error("PDF library unavailable. Reconnect and reload.");
    const { PDFDocument, StandardFonts, rgb, degrees } = window.PDFLib;
    const ensurePdf = async () => {
      if (state.uploadedPdfBytes && state.uploadedPdfBytes.length > 0) return cloneBytes(state.uploadedPdfBytes);
      throw Error("Select a PDF or explicitly load a sample first.");
    };

    const extension = window.PDFFunPublishing.handlers[toolId] || window.PDFFunWorkflows.handlers[toolId] || window.PDFFunPrint.handlers[toolId] || window.PDFFunAdvanced.handlers[toolId] || window.PDFFunExtra.handlers[toolId];
    if (extension) {
      return extension(toolId, { ensurePdf, value, parsePageSelection, pdfResult, textResult, renderToCanvas, createOcrWorker, files: state.uploadedFiles });
    }

    switch (toolId) {
      case "merge-pdf": {
        const out = await PDFDocument.create();
        const bold = await out.embedFont(StandardFonts.HelveticaBold);
        const sep = document.getElementById("optMergeSep")?.checked;
        const sources = [];
        for (const f of state.uploadedFiles) {
          if (isPdf(f)) sources.push({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) });
        }
        if (sources.length < 2) throw Error("Select at least two PDF files.");
        for (const src of sources) {
          if (sep && out.getPageCount()) {
            const sp = out.addPage([595, 842]);
            sp.drawText(sanitizeWinAnsi(src.name), { x: 60, y: 440, size: 22, font: bold, color: rgb(0.15, 0.18, 0.25) });
          }
          const d = await PDFDocument.load(src.bytes);
          const copied = await out.copyPages(d, d.getPageIndices());
          copied.forEach((p) => out.addPage(p));
        }
        return { bytes: new Uint8Array(await out.save()), filename: "merged.pdf", mime: "application/pdf" };
      }

      case "split-pdf": {
        const src = await PDFDocument.load(await ensurePdf());
        const out = await PDFDocument.create();
        const total = src.getPageCount();
        const spec = (document.getElementById("optSplitRange")?.value || "1").trim().toLowerCase();
        const idxs = parsePageSelection(spec, total);
        (await out.copyPages(src, idxs)).forEach((p) => out.addPage(p));
        return { bytes: new Uint8Array(await out.save()), filename: "split.pdf", mime: "application/pdf" };
      }

      case "barcode-generator": {
        const val = document.getElementById("optBarcodeVal")?.value || "PDFFUN-786012";
        const type = document.getElementById("optBarcodeType")?.value || "CODE128";
        const sheet = document.getElementById("optBarcodeSheet")?.value || "sheet";

        const c = document.createElement("canvas");
        if (type === "QR") {
          await window.QRCode.toCanvas(c, val, { width: 256 });
        } else {
          window.JsBarcode(c, val, { format: type, width: 2, height: 70, displayValue: true, fontSize: 13 });
        }
        const pngBytes = dataUrlToUint8Array(c.toDataURL("image/png"));
        const doc = await PDFDocument.create();
        const bold = await doc.embedFont(StandardFonts.HelveticaBold);
        const img = await doc.embedPng(pngBytes);

        if (sheet === "single") {
          const p = doc.addPage([595, 842]);
          p.drawText("PRINTABLE BARCODE / QR CODE LABEL", { x: 50, y: 780, size: 16, font: bold, color: rgb(0.1, 0.15, 0.25) });
          const sc = Math.min(480 / img.width, 220 / img.height);
          p.drawImage(img, { x: (595 - img.width * sc) / 2, y: 460, width: img.width * sc, height: img.height * sc });
        } else {
          const p = doc.addPage([595, 842]);
          p.drawText("MULTI-LABEL PRINTABLE SHEET (2×4 GRID)", { x: 50, y: 800, size: 14, font: bold, color: rgb(0.15, 0.2, 0.3) });
          for (let row = 0; row < 4; row++) {
            for (let col = 0; col < 2; col++) {
              const x = 50 + col * 255;
              const y = 730 - (row + 1) * 165;
              p.drawRectangle({ x, y, width: 240, height: 150, borderColor: rgb(0.8, 0.85, 0.9), borderWidth: 0.8, color: rgb(0.99, 0.99, 1) });
              p.drawText(`LABEL #${row * 2 + col + 1}`, { x: x + 12, y: y + 130, size: 8, font: bold, color: rgb(0.4, 0.45, 0.5) });
              const sc = Math.min(215 / img.width, 100 / img.height);
              p.drawImage(img, { x: x + (240 - img.width * sc) / 2, y: y + 15, width: img.width * sc, height: img.height * sc });
            }
          }
        }
        return { bytes: new Uint8Array(await doc.save()), filename: "barcode-labels.pdf", mime: "application/pdf" };
      }

      case "compress-target": {
        const targetKb = Number(value("optTargetKb", "200"));
        const src = await ensurePdf();
        if (src.length <= targetKb * 1024) return pdfResult(src, "original.pdf", "Already within the target size.");
        const result = await withPdf(src, async pdf => {
          for (const [scale, quality] of [[1.25, 0.75], [0.95, 0.57], [0.65, 0.4], [0.45, 0.3]]) {
            const output = await PDFDocument.create();
            for (let index = 1; index <= pdf.numPages; index++) {
              const page = await pdf.getPage(index);
              const canvas = await renderToCanvas(page, scale);
              const image = await output.embedJpg(dataUrlToUint8Array(canvas.toDataURL("image/jpeg", quality)));
              const { width, height } = page.getViewport({ scale: 1 });
              output.addPage([width, height]).drawImage(image, { x: 0, y: 0, width, height });
            }
            const bytes = await output.save();
            if (bytes.length <= targetKb * 1024) return bytes;
          }
          throw Error("Target size could not be reached. Select a larger limit or split the PDF.");
        });
        return pdfResult(result, `compressed-${targetKb}kb.pdf`);
      }

      case "invoice-generator": {
        const num = document.getElementById("optInvNum")?.value || "INV-001";
        const date = value("optInvDate") || new Date().toLocaleDateString("en-CA");
        const client = document.getElementById("optInvClient")?.value || "Valued Client";
        const cur = (document.getElementById("optInvCur")?.value || "$").split(" ")[0];
        const percentage = Number(value("optInvTax"));
        if (!Number.isFinite(percentage) || percentage < 0 || percentage > 100) {
          throw Error("Enter a tax rate from 0 to 100.");
        }
        const taxRate = percentage / 100;
        const itemsRaw = document.getElementById("optInvItems")?.value || "Standard Services | 500";

        const items = itemsRaw.split("\n").filter(Boolean).map((ln) => {
          const [description, price, ...extra] = ln.split("|");
          const amount = Number(price);
          if (!description?.trim() || !price?.trim() || extra.length || !Number.isFinite(amount) || amount < 0) {
            throw Error("Enter each item as Description | Amount (zero or higher).");
          }
          return { desc: description.trim(), amount };

        });

        const subtotal = items.reduce((acc, it) => acc + it.amount, 0);
        const tax = subtotal * taxRate;
        const total = subtotal + tax;

        let invText = `INVOICE: ${num}\nDate: ${date}\nBilled To: ${client}\n\n`;
        invText += "--------------------------------------------------------\n";
        items.forEach((it) => {
          invText += `${it.desc.padEnd(35, " ")} ${cur} ${it.amount.toFixed(2)}\n`;
        });
        invText += "--------------------------------------------------------\n";
        invText += `Subtotal: ${cur} ${subtotal.toFixed(2)}\n`;
        invText += `Tax / VAT (${(taxRate * 100).toFixed(0)}%): ${cur} ${tax.toFixed(2)}\n`;
        invText += `TOTAL DUE: ${cur} ${total.toFixed(2)}\n\n`;
        invText += "Thank you for your business! Payment due within 15 days.";

        return { bytes: await createTextPdf(`Official Invoice — ${num}`, invText), filename: `${num}.pdf`, mime: "application/pdf" };
      }

      case "ocr-pdf": {
        const src = await ensurePdf();
        const language = value("optOcrLang", "eng");
        const pages = await extractPagesTextFromBytes(src, 3);
        const report = await withPdf(src, async pdf => {
          let worker;
          try {
            const results = [];
            for (const page of pages) {
              let { text } = page;
              let source = "Selectable text";
              if (!text) {
                source = "OCR";
                if (!worker) {
                  worker = await createOcrWorker(language);
                }
                const canvas = await renderToCanvas(await pdf.getPage(page.pageNum), 2);
                text = (await worker.recognize(canvas)).data.text.trim();
              }
              results.push(`Page ${page.pageNum} (${source})\n${text || "(No text recognized)"}`);
            }
            return results.join("\n\n");
          } finally {
            if (worker) await worker.terminate();
          }
        });
        return textResult(report, "ocr-extracted-text.txt");
      }

      case "ai-summarizer": {
        const pages = await extractPagesTextFromBytes(await ensurePdf());
        const allText = pages.map((p) => p.text).join(" ");
        const { summary, keywords, wordCount, readTime } = extractSmartSummary(allText, 6);
        const report = `EXECUTIVE DOCUMENT SUMMARY & DIGEST\n========================================\nDocument Scope: ${pages.length} Pages | ${wordCount} Words | ${readTime}\nKey Topics Detected: ${keywords.join(", ") || "General Overview"}\n\nKEY TAKEAWAYS & HIGHLIGHTS:\n\n${summary}`;

        return {
          bytes: await createTextPdf("Executive Document Summary", report),
          downloadBytes: new TextEncoder().encode(report),
          textPreview: report,
          filename: "executive-summary.txt",
          mime: "text/plain"
        };
      }

      case "pdf-to-powerpoint": {
        const pages = await extractPagesTextFromBytes(await ensurePdf());
        {
          const PptxGenJS = await loadLibrary("/vendor/pptxgen.js", "PptxGenJS");
          const pptx = new PptxGenJS();
          pptx.layout = "LAYOUT_16x9";
          pages.forEach((p) => {
            const slide = pptx.addSlide();
            slide.background = { color: "F8FAFC" };
            slide.addText(`Slide ${p.pageNum} — PDF Presentation Notes`, { x: 0.8, y: 0.6, w: 8.5, h: 0.6, fontSize: 18, bold: true, color: "0F172A" });
            slide.addText(p.text.slice(0, 750) || "(No readable text layer on this page)", { x: 0.8, y: 1.4, w: 8.5, h: 4.8, fontSize: 12, color: "334155", lineSpacing: 20 });
          });
          const pptxBlob = await pptx.write({ outputType: "blob" });
          const pptxU8 = new Uint8Array(await pptxBlob.arrayBuffer());
          return { downloadBytes: pptxU8, textPreview: pages.map(page => `Slide ${page.pageNum}\n${page.text}`).join("\n\n"),
            filename: "presentation.pptx", mime: "application/vnd.openxmlformats-officedocument.presentationml.presentation" };
        }
      }

      case "pdf-to-png": {
        const src = await ensurePdf();
        const number = Number(value("optExtra", "1"));
        const downloadBytes = await withPdf(src, async pdf => {
          if (!Number.isInteger(number) || number < 1 || number > pdf.numPages) {
            throw Error(`Enter a page number from 1 to ${pdf.numPages}.`);
          }
          const canvas = await renderToCanvas(await pdf.getPage(number), 2);
          return dataUrlToUint8Array(canvas.toDataURL("image/png"));
        });
        return { bytes: src, downloadBytes, filename: `page-${number}.png`, mime: "image/png" };
      }

      case "rotate-pdf":
      case "organize-pdf":
      case "crop-pdf":
      case "page-numbers":
      case "add-watermark":
      case "edit-pdf":
      case "visual-page-deleter":
      case "resize-pdf":
      case "metadata-scrubber":
      case "flatten-pdf":
      case "bates-numbering":
      case "add-header-footer": {
        let pdf = await PDFDocument.load(await ensurePdf(), { updateMetadata: false });
        const setting = value("optExtra").trim();
        const pages = pdf.getPages();

        switch (toolId) {
          case "organize-pdf": {
            const out = await PDFDocument.create();
            const order = parsePageSelection(setting, pages.length);
            for (const index of order) {
              const [copy] = await out.copyPages(pdf, [index]);
              out.addPage(copy);
            }
            pdf = out;
            break;
          }
          case "visual-page-deleter": {
            const selected = [...new Set(parsePageSelection(setting, pages.length))].sort((a, b) => b - a);
            if (selected.length === pages.length) throw Error("Keep at least one page.");
            selected.forEach(index => pdf.removePage(index));
            break;
          }
          case "rotate-pdf": {
            const rotation = Number(setting);
            if (![90, 180, 270].includes(rotation)) throw Error("Use 90, 180 or 270 degrees.");
            pages.forEach(page => page.setRotation(degrees((page.getRotation().angle + rotation) % 360)));
            break;
          }
          case "crop-pdf": {
            const margin = Number(setting);
            for (const page of pages) {
              const box = page.getCropBox();
              if (!setting || !Number.isFinite(margin) || margin < 0 || margin * 2 >= Math.min(box.width, box.height)) {
                throw Error("Enter a margin smaller than half the shortest page side.");
              }
              page.setCropBox(box.x + margin, box.y + margin, box.width - margin * 2, box.height - margin * 2);
            }
            break;
          }
          case "resize-pdf": {
            const size = { a4: [595.28, 841.89], letter: [612, 792] }[setting.toLowerCase()];
            if (!size) throw Error("Choose A4 or Letter.");
            const out = await PDFDocument.create();
            for (const page of pages) {
              const resized = out.addPage(size);
              if (!page.node.Contents()) continue;
              const embedded = await out.embedPage(page);
              const scale = Math.min(size[0] / embedded.width, size[1] / embedded.height);
              const { width, height } = embedded.scale(scale);
              resized.drawPage(embedded, { x: (size[0] - width) / 2, y: (size[1] - height) / 2, width, height });
            }
            pdf = out;
            break;
          }
          case "metadata-scrubber": {
            const infoReference = pdf.context.trailerInfo.Info;
            const info = infoReference && pdf.context.lookup(infoReference, PDFLib.PDFDict);
            if (info) for (const key of ["Author", "Title", "Subject", "Keywords", "Creator", "Producer", "CreationDate", "ModDate"]) {
              info.delete(PDFLib.PDFName.of(key));
            }
            const metadataKey = PDFLib.PDFName.of("Metadata");
            const metadata = pdf.catalog.get(metadataKey);
            pdf.catalog.delete(metadataKey);
            if (metadata instanceof PDFLib.PDFRef) pdf.context.delete(metadata);
            break;
          }
          case "flatten-pdf":
            if (!pdf.getForm().getFields().length) throw Error("This PDF has no interactive form fields.");
            pdf.getForm().flatten();
            break;
          default: {
            const font = await pdf.embedFont(StandardFonts.Helvetica);
            for (const [index, page] of pages.entries()) {
              if (toolId === "edit-pdf" && index > 0) break;
              const box = page.getCropBox();
              const isNumber = toolId === "page-numbers";
              const isWatermark = toolId === "add-watermark";
              const isTop = setting === "top-right" || toolId === "edit-pdf" || toolId === "add-header-footer";
              const raw = isNumber ? String(index + 1) :
                toolId === "bates-numbering" ? setting + String(index + 1).padStart(6, "0") : setting;
              const text = sanitizeWinAnsi(raw).replace(/\s+/g, " ").trim();
              if (!text) throw Error("Enter printable text.");
              const size = Math.min(isWatermark ? 24 : 12, (box.width - 24) / font.widthOfTextAtSize(text, 1));
              if (size < 4 || box.height < 42) throw Error("The text does not fit on all selected pages.");
              const width = font.widthOfTextAtSize(text, size);
              const x = isWatermark || (isNumber && setting === "bottom-center") ? (box.width - width) / 2 :
                isNumber ? box.width - 12 - width : 12;
              const y = isWatermark ? box.height / 2 : isTop ? box.height - 28 : 12;
              page.drawText(text, { x: box.x + x, y: box.y + y, size, font,
                opacity: isWatermark ? 0.3 : 1, color: rgb(0.25, 0.25, 0.25) });
            }
          }
        }
        return pdfResult(await pdf.save(), `${toolId}.pdf`);
      }

      case "pdf-to-text":
      case "pdf-to-markdown": {
        const pages = await extractPagesTextFromBytes(await ensurePdf());
        const markdown = toolId === "pdf-to-markdown";
        const text = pages.map(page => `${markdown ? "## " : ""}Page ${page.pageNum}\n\n${page.text}`).join("\n\n");
        return textResult(text, markdown ? "document.md" : "document.txt", markdown ? "text/markdown" : "text/plain");
      }
      case "jpg-to-pdf": {
        const doc = await PDFDocument.create();
        if (!state.uploadedFiles.length) throw Error("Select JPG or PNG images.");
        for (const file of state.uploadedFiles) {
          const bytes = await file.arrayBuffer();
          const png = file.type === "image/png" || /\.png$/i.test(file.name);
          const image = png ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
          const scale = Math.min(555 / image.width, 802 / image.height);
          const { width, height } = image.scale(scale);
          doc.addPage([595, 842]).drawImage(image, { x: (595 - width) / 2, y: (842 - height) / 2, width, height });
        }
        return pdfResult(await doc.save(), "images.pdf");
      }
      case "pdf-to-jpg": {
        const src = await ensurePdf();
        const zip = new window.JSZip();
        await withPdf(src, async pdf => {
          for (let index = 1; index <= pdf.numPages; index++) {
            const canvas = await renderToCanvas(await pdf.getPage(index), 1.5);
            zip.file(`page-${index}.jpg`, dataUrlToUint8Array(canvas.toDataURL("image/jpeg", 0.9)));
          }
        });
        return { bytes: src, downloadBytes: await zip.generateAsync({ type: "uint8array" }), filename: "pages.zip", mime: "application/zip" };
      }
      case "compress-pdf": {
        const src = await ensurePdf();
        const doc = await PDFDocument.load(src, { updateMetadata: false });
        const rewritten = await doc.save({ useObjectStreams: true });
        if (rewritten.length >= src.length) return pdfResult(src, "original.pdf", "The original is already smaller than the lossless rewrite.");
        return pdfResult(rewritten, "compressed.pdf");
      }
      default: { throw Error("This tool is not implemented yet."); }
    }
  }

  async function runTool() {
    const tool = state.activeToolId;
    const status = byId("toolStatusText");
    status.textContent = "Processing on your device…";
    clearResult();
    try {
      await loadToolDependencies();
      const res = await processToolEngine(tool);
      const bytes = res.downloadBytes || res.bytes;
      state.outputBytes = res.bytes;
      state.outputBlob = new Blob([bytes], { type: res.mime || "application/pdf" });
      state.outputFilename = res.filename || "output.pdf";
      window.PDFFunHistory.record(tool);
      window.PDFFunUsage?.record(tool);

      byId("downloadBtn").disabled = false;
      const ready = `Ready: ${state.outputFilename} (${formatBytes(bytes.length)})`;
      status.textContent = res.note ? `${ready}. ${res.note}` : ready;

      if (res.textPreview !== undefined) {
        resetPreviewPanel();
        byId("previewEmptyState").classList.add("hidden");
        byId("textPreviewBox").textContent = res.textPreview;
        byId("textPreviewBox").classList.remove("hidden");
      } else if (res.bytes) {
        try {
          await loadPdfPreview(res.bytes);
        } catch {
          status.textContent += " Preview unavailable. The download is ready.";
        }
      }
    } catch (error) {
      reportError(error);
    }
  }

  window.runActiveTool = async function () {
    if (busy) return;
    setBusy(true);
    try {
      await runTool();
    } finally {
      setBusy(false);
    }
  };

  async function loadPdfPreview(pdfBytes) {
    const currentPage = state.previewPageNum;
    resetPreviewPanel();
    const revision = previewRevision;
    const task = previewTask = openPdf(pdfBytes);
    const doc = await task.promise;
    if (revision !== previewRevision) return;
    state.previewDoc = doc;
    state.previewTotalPages = doc.numPages;
    state.previewPageNum = Math.min(currentPage, doc.numPages);
    await renderPreviewPage();
  }

  function updatePreviewControls() {
    byId("previewPrev").disabled = busy || state.previewPageNum <= 1;
    byId("previewNext").disabled = busy || state.previewPageNum >= state.previewTotalPages;
    byId("previewPageCounter").textContent = state.previewTotalPages
      ? `${state.previewPageNum} / ${state.previewTotalPages}` : "0 / 0";
  }

  function renderPreviewPage() {
    const revision = previewRevision;
    const requestedPage = state.previewPageNum;
    state.currentRenderTask?.cancel();
    renderQueue = renderQueue.catch(() => {}).then(async () => {
      if (revision !== previewRevision || requestedPage !== state.previewPageNum || !state.previewDoc) return;
      const page = await state.previewDoc.getPage(requestedPage);
      if (revision !== previewRevision || requestedPage !== state.previewPageNum) return;
      const { canvas, viewport } = exportCanvas(page, 1.3);
      const target = byId("pdfPreviewCanvas");
      const render = state.currentRenderTask = page.render({ canvas, canvasContext: canvas.getContext("2d"), viewport });
      try {
        await render.promise;
        if (revision !== previewRevision || requestedPage !== state.previewPageNum) return;
        target.width = canvas.width;
        target.height = canvas.height;
        target.getContext("2d").drawImage(canvas, 0, 0);
        byId("previewEmptyState").classList.add("hidden");
        byId("textPreviewBox").classList.add("hidden");
        target.classList.remove("hidden");
        updatePreviewControls();
      } catch (error) {
        if (error.name !== "RenderingCancelledException") throw error;
      } finally {
        if (state.currentRenderTask === render) state.currentRenderTask = null;
      }
    });
    return renderQueue;
  }

  window.changePreviewPage = function (delta) {
    if (busy || !state.previewDoc) return;
    const page = Math.max(1, Math.min(state.previewTotalPages, state.previewPageNum + delta));
    if (page === state.previewPageNum) return;
    state.previewPageNum = page;
    void renderPreviewPage().catch(reportError);
  };

  window.triggerDownload = function () {
    if (!state.outputBlob) return;
    if (typeof window.PDFFunAndroid?.save === "function") {
      const { outputBlob, outputFilename } = state;
      if (outputBlob.size > 16 * 1024 * 1024) {
        reportError(Error("The Android test app supports saving files up to 16 MiB."));
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const data = String(reader.result);
        window.PDFFunAndroid.save(outputFilename || "output.pdf", outputBlob.type, data.slice(data.indexOf(",") + 1));
      };
      reader.onerror = () => reportError(Error("The Android test app could not read this export."));
      reader.readAsDataURL(outputBlob);
      return;
    }
    const url = URL.createObjectURL(state.outputBlob);
    const a = document.createElement("a");
    a.href = url;
    a.download = state.outputFilename || "output.pdf";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(`Downloading ${state.outputFilename}...`, "⬇️");
  };

  // PWA Install Prompt Listener
  let deferredPrompt = null;
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPrompt = e;
    const pwaBar = document.getElementById("pwaInstallBanner");
    if (pwaBar) pwaBar.classList.remove("hidden");
  });

  window.installPwaApp = async function () {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === "accepted") {
      showToast("Thank you for installing PDFFun Pro App!", "📱");
    }
    deferredPrompt = null;
    const pwaBar = document.getElementById("pwaInstallBanner");
    if (pwaBar) pwaBar.classList.add("hidden");
  };

  window.addEventListener("DOMContentLoaded", () => {
    const input = byId("primaryFileInput");
    const zone = byId("fileDropZone");
    byId("selectDocument").addEventListener("click", () => input.click());
    input.addEventListener("change", () => {
      const files = Array.from(input.files);
      input.value = "";
      void selectFiles(files);
    });
    zone.addEventListener("dragover", event => {
      event.preventDefault();
      if (!busy) zone.classList.add("dragging");
    });
    zone.addEventListener("dragleave", () => zone.classList.remove("dragging"));
    zone.addEventListener("drop", event => {
      event.preventDefault();
      zone.classList.remove("dragging");
      void selectFiles(event.dataTransfer.files);
    });
    byId("favoriteTool").addEventListener("click", () => {
      if (window.PDFFunHistory.toggle(state.activeToolId) === null) {
        byId("toolStatusText").textContent = "Favorites are unavailable in this browser.";
      }
      updateFavoriteButton();
    });
    window.addEventListener("pdffun:locale", () => {
      if (byId("toolWorkspaceView").classList.contains("hidden")) return;
      updateToolCopy(activeTool());
      updateFavoriteButton();
    });
    byId("closeWorkspace").addEventListener("click", () => {
      if (busy) return;
      resetPreviewPanel();
      clearResult();
      state.uploadedFiles = [];
      state.uploadedPdfBytes = null;
      byId("toolWorkspaceView").classList.add("hidden");
      document.querySelector(`[data-tool-id="${activeTool().id}"]`)?.focus();
    });
    const id = new URLSearchParams(location.search).get("tool");
    if (id && TOOLS.some(tool => tool.id === id)) window.selectTool(id);
    updatePreviewControls();
  });
})(window, document);
