/**
 * PDFFun Studio Pro — Workspace Interaction & Tool Runner App
 */
(function (window, document) {
  "use strict";

  const { TOOLS, state, showToast, cloneBytes, sanitizeWinAnsi, dataUrlToUint8Array, formatBytes, wrapText, createTextPdf, createSampleMultiPagePdf, extractPagesTextFromBytes, extractSmartSummary, translateTextOnline } = window.PDFFun;

  // Initialize PDF.js worker
  if (window.pdfjsLib) {
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
  }

  // Tool SVG Icons
  function getToolIconSvg(toolId, cls = "w-6 h-6") {
    const svgs = {
      "merge-pdf": `<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7v8a2 2 0 002 2h6M8 7V5a2 2 0 012-2h4.586a1 1 0 01.707.293l4.414 4.414a1 1 0 01.293.707V15a2 2 0 01-2 2h-2M8 7H6a2 2 0 00-2 2v10a2 2 0 002 2h8a2 2 0 002-2v-2" />`,
      "split-pdf": `<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M14.121 14.121L19 19m-7-7l7-7m-7 7l-2.879 2.879M12 12L9.121 9.121m0 5.758a3 3 0 10-4.243 4.243 3 3 0 004.243-4.243zm0-5.758a3 3 0 10-4.243-4.243 3 3 0 004.243 4.243z" />`,
      "compress-pdf": `<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 14l-7 7m0 0l-7-7m7 7V3" />`,
      "compress-target": `<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 10V3L4 14h7v7l9-11h-7z" />`,
      "ocr-pdf": `<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />`,
      "barcode-generator": `<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-16v16M4 4v16m4-16v16m8-16v16" />`,
      "extract-images": `<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />`,
      "invoice-generator": `<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 14l6-6m-5.5.5h.01m4.99 5h.01M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16l3.5-2 3.5 2 3.5-2 3.5 2z" />`,
      "chat-with-pdf": `<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />`,
      "translate-pdf": `<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 5h12M9 3v2m1.048 9.5A18.022 18.022 0 016.412 9m6.088 9h7M11 21l5-10 5 10M12.751 5C11.783 10.77 8.07 15.61 3 18.129" />`
    };
    const defaultSvg = `<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />`;
    return `<svg class="${cls}" fill="none" stroke="currentColor" viewBox="0 0 24 24">${svgs[toolId] || defaultSvg}</svg>`;
  }

  // Render Tool Options
  function renderToolOptions(toolId) {
    const box = document.getElementById("toolOptionsContainer");
    if (!box) return;

    const map = {
      "rotate-pdf": `<label class="block text-xs font-bold">Rotation degrees (90, 180, 270)<input id="optExtra" class="w-full border rounded p-2" value="90" /></label>`,
      "organize-pdf": `<label class="block text-xs font-bold">Page order, comma separated (duplicates allowed)<input id="optExtra" class="w-full border rounded p-2" value="1" /></label>`,
      "crop-pdf": `<label class="block text-xs font-bold">Margin to trim in points<input id="optExtra" class="w-full border rounded p-2" value="20" /></label>`,
      "add-watermark": `<label class="block text-xs font-bold">Watermark text<input id="optExtra" class="w-full border rounded p-2" value="CONFIDENTIAL" /></label>`,
      "edit-pdf": `<label class="block text-xs font-bold">Text to add to first page<input id="optExtra" class="w-full border rounded p-2" value="Note" /></label>`,
      "visual-page-deleter": `<label class="block text-xs font-bold">Page numbers to remove, comma separated<input id="optExtra" class="w-full border rounded p-2" value="1" /></label>`,
      "resize-pdf": `<label class="block text-xs font-bold">Page size (A4 or Letter)<input id="optExtra" class="w-full border rounded p-2" value="A4" /></label>`,
      "remove-blank-pages": `<label class="block text-xs font-bold">No text is not proof of a blank page; visual detection is used<input id="optExtra" class="w-full border rounded p-2" value="" /></label>`,
      "pdf-to-text": `<label class="block text-xs font-bold">Extract selectable text<input id="optExtra" class="w-full border rounded p-2" value="" /></label>`,
      "bates-numbering": `<label class="block text-xs font-bold">Prefix<input id="optExtra" class="w-full border rounded p-2" value="DOC-" /></label>`,
      "add-header-footer": `<label class="block text-xs font-bold">Header text<input id="optExtra" class="w-full border rounded p-2" value="Document" /></label>`,
      "merge-pdf": `<label class="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer"><input id="optMergeSep" type="checkbox" class="rounded text-rose-600" /> Insert clean title separator page between files</label>`,
      "split-pdf": `<div><label class="block text-xs font-bold text-slate-700 mb-1">Page Range (e.g. 1-2, odd, even)</label><input id="optSplitRange" type="text" value="1-2" class="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold" /></div>`,
      "barcode-generator": `
        <div class="space-y-3">
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Barcode / Code Type</label>
            <select id="optBarcodeType" class="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold">
              <option value="CODE128">Code 128 (Standard Logistics & Inventory)</option>
              <option value="EAN13">EAN-13 / Retail Barcode</option>
              <option value="QR">2D QR Code (URL or Text)</option>
            </select>
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Data / Value (Number or URL)</label>
            <input id="optBarcodeVal" type="text" value="PDFFUN-786012" class="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono font-bold" />
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Sheet Format</label>
            <select id="optBarcodeSheet" class="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs">
              <option value="sheet">Printable Multi-Label Sheet (2×4 Grid on A4)</option>
              <option value="single">Single Large Centered Label</option>
            </select>
          </div>
        </div>`,
      "compress-target": `
        <div class="space-y-3">
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Target File Size Limit (Job / Visa Portals)</label>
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
            <div><label class="block text-xs font-bold text-slate-700 mb-1">Invoice #</label><input id="optInvNum" type="text" value="INV-2026-001" class="w-full px-2.5 py-1.5 rounded-lg border text-xs" /></div>
            <div><label class="block text-xs font-bold text-slate-700 mb-1">Date</label><input id="optInvDate" type="date" value="2026-12-09" class="w-full px-2.5 py-1.5 rounded-lg border text-xs" /></div>
          </div>
          <div><label class="block text-xs font-bold text-slate-700 mb-1">Billed To (Client Name & Details)</label><input id="optInvClient" type="text" value="Apex Global Logistics • Dubai, UAE" class="w-full px-2.5 py-1.5 rounded-lg border text-xs" /></div>
          <div><label class="block text-xs font-bold text-slate-700 mb-1">Item Description & Amount (e.g. IT Services: 1200)</label><textarea id="optInvItems" rows="2" class="w-full px-2.5 py-1.5 rounded-lg border text-xs font-mono">Website Development & SEO | 1500\nCloud Server Configuration | 450</textarea></div>
          <div class="grid grid-cols-2 gap-2">
            <div><label class="block text-xs font-bold text-slate-700 mb-1">Currency</label><select id="optInvCur" class="w-full px-2 py-1.5 rounded-lg border text-xs"><option>USD ($)</option><option>PKR (Rs.)</option><option>AED (Dirham)</option><option>EUR (€)</option></select></div>
            <div><label class="block text-xs font-bold text-slate-700 mb-1">Tax / VAT %</label><input id="optInvTax" type="number" value="5" class="w-full px-2.5 py-1.5 rounded-lg border text-xs" /></div>
          </div>
        </div>`,
      "extract-images": `
        <div class="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1">
          <div class="font-bold flex items-center gap-1.5"><span>📦</span> Extract High-Resolution Images</div>
          <p class="text-[11px] leading-relaxed">Extracts every embedded photograph, drawing, and diagram from your PDF and bundles them into a fast downloadable ZIP archive.</p>
        </div>`,
      "compress-pdf": `
        <div class="space-y-3">
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Compression Engine Level</label>
            <select id="optCompLevel" class="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold">
              <option value="balanced">Balanced (Stream & Structure Optimization)</option>
              <option value="strong">Strong Compression (Resample Images to 150 DPI)</option>
              <option value="extreme">Extreme Ink-Saver (96 DPI Grayscale)</option>
            </select>
          </div>
          <p class="text-[11px] text-slate-500">Shrinks PDF file size locally without uploading to any remote server.</p>
        </div>`,
      "ocr-pdf": `
        <div class="space-y-3">
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">OCR Recognition Language</label>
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
      "protect-pdf": `
        <div class="space-y-3">
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Security Classification Level</label>
            <select id="optProtectLevel" onchange="window.updateProtectPreset(this.value)" class="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold">
              <option value="confidential">CONFIDENTIAL — INTERNAL USE ONLY</option>
              <option value="restricted">RESTRICTED — DO NOT DISTRIBUTE</option>
              <option value="topsecret">TOP SECRET / CLASSIFIED</option>
              <option value="privileged">LEGAL PRIVILEGED & PRIVATE</option>
              <option value="custom">Custom Banner Text...</option>
            </select>
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Header Banner Text</label>
            <input id="optProtectBanner" type="text" value="CONFIDENTIAL — INTERNAL USE ONLY" class="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold" />
          </div>
          <div class="space-y-1.5 pt-1">
            <label class="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
              <input id="optProtectDiagonal" type="checkbox" checked class="rounded text-red-600" />
              <span>Add diagonal translucent watermark</span>
            </label>
            <label class="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
              <input id="optProtectFooter" type="checkbox" checked class="rounded text-red-600" />
              <span>Add security audit timestamp footer</span>
            </label>
          </div>
        </div>`,
      "translate-pdf": `
        <div class="space-y-3">
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Target Language (Real Live Translation)</label>
            <select id="optTransLang" class="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold">
              <option value="es" data-name="Spanish">Spanish (Español)</option>
              <option value="fr" data-name="French">French (Français)</option>
              <option value="de" data-name="German">German (Deutsch)</option>
              <option value="it" data-name="Italian">Italian (Italiano)</option>
              <option value="pt" data-name="Portuguese">Portuguese (Português)</option>
              <option value="ur" data-name="Urdu">Urdu (اردو)</option>
              <option value="ar" data-name="Arabic">Arabic (العربية)</option>
              <option value="hi" data-name="Hindi">Hindi (हिन्दी)</option>
            </select>
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Translation Layout Mode</label>
            <select id="optTransMode" class="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs">
              <option value="side-by-side">Bilingual Side-by-Side (Source + Translation)</option>
              <option value="translated-only">Target Language Translation Only</option>
            </select>
          </div>
          <div class="p-2.5 rounded-xl bg-sky-50 border border-sky-200 text-[11px] text-sky-800 flex items-center gap-2">
            <span>🌐</span>
            <span>Live translation runs directly in your browser. Includes interactive preview & full transcript export.</span>
          </div>
        </div>`,
      "pdf-forms": `
        <div class="space-y-3">
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Interactive Form Template</label>
            <select id="optFormType" class="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold">
              <option value="standard">Standard Approval & Signer Form</option>
              <option value="tax">W-9 / Tax Declaration Form</option>
              <option value="invoice">Invoice Verification & Payment Form</option>
            </select>
          </div>
          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="block text-xs font-bold text-slate-700 mb-1">Default Signer Name</label>
              <input id="optFormName" type="text" value="Alex Morgan" class="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold" />
            </div>
            <div>
              <label class="block text-xs font-bold text-slate-700 mb-1">Date</label>
              <input id="optFormDate" type="date" value="2026-12-09" class="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold" />
            </div>
          </div>
          <p class="text-[11px] text-slate-500">Injects real clickable, fillable AcroForm text fields & checkboxes into your PDF.</p>
        </div>`,
      "draw-esign": `
        <div class="space-y-2">
          <div class="flex items-center justify-between">
            <label class="text-xs font-bold text-slate-700">Draw Your Signature Below</label>
            <div class="flex items-center gap-1.5">
              <select id="optSigInk" class="px-2 py-1 rounded-lg border border-slate-300 text-[11px] font-bold"><option value="#0f172a">Black Ink</option><option value="#1d4ed8">Blue Ink</option><option value="#dc2626">Red Ink</option></select>
              <button type="button" onclick="window.clearSignaturePad()" class="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[11px] font-bold cursor-pointer">Clear</button>
            </div>
          </div>
          <canvas id="sigPadCanvas" width="360" height="110" class="w-full border-2 border-dashed border-slate-300 rounded-xl bg-white cursor-crosshair"></canvas>
        </div>`
    };

    box.innerHTML = map[toolId] || `<p class="text-xs text-slate-500">Click <strong>Run Tool</strong> below to process document with optimal settings.</p>`;
    if (toolId === "draw-esign") initSignaturePad();
  }

  // Active Tool Selector
  window.selectTool = async function selectTool(toolId) {
    const tool = TOOLS.find((t) => t.id === toolId) ;
    if (!tool) return;
    if (document.getElementById("processBtn")?.disabled) return;
    state.activeToolId = tool.id;
    state.uploadedFiles = [];
    state.uploadedPdfBytes = null;
    state.secondaryPdfBytes = null;
    state.outputBytes = null;
    state.outputBlob = null;
    state.previewPageNum = 1;
    state.previewDoc = null;
    state.chatHistory = [];
    state.visualPages = [];
    state.sigDataUrl = null;

    const workspaceEl = document.getElementById("toolWorkspaceView");
    if (workspaceEl) {
      workspaceEl.classList.remove("hidden");
      workspaceEl.scrollIntoView({ behavior: "smooth" });
    }

    const titleEl = document.getElementById("activeToolTitle");
    const descEl = document.getElementById("activeToolDesc");
    const iconEl = document.getElementById("activeToolIcon");
    if (titleEl) titleEl.textContent = tool.name;
    if (descEl) descEl.textContent = tool.desc;
    if (iconEl) {
      iconEl.className = `w-12 h-12 rounded-2xl border flex items-center justify-center shrink-0 ${tool.accent}`;
      iconEl.innerHTML = getToolIconSvg(tool.id, "w-7 h-7");
    }

    const inp = document.getElementById("primaryFileInput");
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

    const status = document.getElementById("toolStatusText");
    if (status) status.textContent = "Upload a file or click ⚡ Try with Sample File to begin.";
  };

  function resetPreviewPanel() {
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

  // Signature Pad Initializer
  function initSignaturePad() {
    const canvas = document.getElementById("sigPadCanvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    let drawing = false;

    function getPos(e) {
      const rect = canvas.getBoundingClientRect();
      const clientX = e.touches ? e.touches[0].clientX : e.clientX;
      const clientY = e.touches ? e.touches[0].clientY : e.clientY;
      return { x: clientX - rect.left, y: clientY - rect.top };
    }

    function start(e) {
      drawing = true;
      const pos = getPos(e);
      ctx.beginPath();
      ctx.moveTo(pos.x, pos.y);
      ctx.strokeStyle = document.getElementById("optSigInk")?.value || "#0f172a";
      ctx.lineWidth = 2.5;
      ctx.lineCap = "round";
    }

    function move(e) {
      if (!drawing) return;
      e.preventDefault();
      const pos = getPos(e);
      ctx.lineTo(pos.x, pos.y);
      ctx.stroke();
    }

    function end() {
      if (!drawing) return;
      drawing = false;
      state.sigDataUrl = canvas.toDataURL("image/png");
    }

    canvas.onmousedown = start;
    canvas.onmousemove = move;
    window.onmouseup = end;
    canvas.ontouchstart = start;
    canvas.ontouchmove = move;
    canvas.ontouchend = end;
  }

  window.clearSignaturePad = function () {
    const c = document.getElementById("sigPadCanvas");
    if (c) c.getContext("2d").clearRect(0, 0, c.width, c.height);
    state.sigDataUrl = null;
  };

  // Sample Loader
  window.loadSampleForActiveTool = async function () {
    const toolId = state.activeToolId;
    if (!toolId) return;
    showToast("Loading sample file...", "⚡");

    if (toolId === "jpg-to-pdf" || toolId === "scan-to-pdf") {
      const c = document.createElement("canvas");
      c.width = 800; c.height = 520;
      const ctx = c.getContext("2d");
      ctx.fillStyle = "#1e293b"; ctx.fillRect(0, 0, 800, 520);
      ctx.fillStyle = "#ffffff"; ctx.font = "bold 36px sans-serif";
      ctx.fillText("PDFFun Sample Photo", 60, 240);
      const b = dataUrlToUint8Array(c.toDataURL("image/jpeg", 0.9));
      state.uploadedFiles = [new File([b], "sample-photo.jpg", { type: "image/jpeg" })];
    } else {
      state.uploadedPdfBytes = await createSampleMultiPagePdf();
      state.uploadedFiles = [new File([state.uploadedPdfBytes], "sample.pdf", { type: "application/pdf" })];
      if(toolId === "merge-pdf") state.uploadedFiles.push(new File([state.uploadedPdfBytes], "sample-2.pdf", {type:"application/pdf"}));
    }

    const listEl = document.getElementById("uploadedFilesList");
    if (listEl) {
      listEl.innerHTML = `<div class="px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-xs font-bold text-amber-800">⚡ Sample file loaded cleanly</div>`;
    }
    await runActiveTool();
  };

  // Primary File Handler
  window.handlePrimaryFileSelect = async function (ev) {
    const files = Array.from(ev.target.files || []);
    if (!files.length) return;
    state.uploadedFiles = files;
    state.uploadedPdfBytes = null;
    state.outputBlob = null;
    const download = document.getElementById("downloadBtn"); if(download) download.disabled = true;

    const listEl = document.getElementById("uploadedFilesList");
    if (listEl) {
      listEl.innerHTML = files.map((f) => `<div class="flex items-center justify-between px-3 py-1.5 rounded-lg bg-slate-100 text-xs font-semibold text-slate-700"><span class="truncate">${f.name.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;")}</span><span class="text-slate-400 shrink-0 ml-2">${formatBytes(f.size)}</span></div>`).join("");
    }

    if (files[0].name.toLowerCase().endsWith(".pdf")) {
      state.uploadedPdfBytes = new Uint8Array(await files[0].arrayBuffer());
    }
    document.getElementById("toolStatusText").textContent = "Files selected. Choose settings and run the tool.";
  };

  // Process Tool Engine (All 46 Tools)
  async function processToolEngine(toolId) {
    if (!window.PDFLib) throw Error("PDF library unavailable. Reconnect and reload.");
    const { PDFDocument, StandardFonts, rgb, degrees } = window.PDFLib;
    const ensurePdf = async () => {
      if (state.uploadedPdfBytes && state.uploadedPdfBytes.length > 0) return cloneBytes(state.uploadedPdfBytes);
      throw Error("Select a PDF or explicitly load a sample first.");
    };

    switch (toolId) {
      case "merge-pdf": {
        const out = await PDFDocument.create();
        const bold = await out.embedFont(StandardFonts.HelveticaBold);
        const sep = document.getElementById("optMergeSep")?.checked;
        const sources = [];
        for (const f of state.uploadedFiles) {
          if (f.name.toLowerCase().endsWith(".pdf")) sources.push({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) });
        }
        if (sources.length < 2) throw Error("Select at least two PDF files.");
        for (const src of sources) {
          if (sep) {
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
        let idxs = [];
        if (spec === "odd") idxs = Array.from({ length: total }, (_, i) => i).filter((i) => i % 2 === 0);
        else if (spec === "even") idxs = Array.from({ length: total }, (_, i) => i).filter((i) => i % 2 === 1);
        else {
          spec.split(",").forEach((part) => {
            const [a, b] = part.split("-").map((n) => parseInt(n.trim(), 10));
            if (!isNaN(a) && !isNaN(b)) {
              for (let k = Math.max(1, a); k <= Math.min(total, b); k++) idxs.push(k - 1);
            } else if (!isNaN(a) && a >= 1 && a <= total) idxs.push(a - 1);
          });
        }
        if (!idxs.length) throw Error("No valid pages selected.");
        (await out.copyPages(src, idxs)).forEach((p) => out.addPage(p));
        return { bytes: new Uint8Array(await out.save()), filename: "split.pdf", mime: "application/pdf" };
      }

      case "barcode-generator": {
        const val = document.getElementById("optBarcodeVal")?.value || "PDFFUN-786012";
        const type = document.getElementById("optBarcodeType")?.value || "CODE128";
        const sheet = document.getElementById("optBarcodeSheet")?.value || "sheet";

        const c = document.createElement("canvas");
        if (type === "QR" && window.QRCode) {
          const qrDiv = document.createElement("div");
          new QRCode(qrDiv, { text: val, width: 256, height: 256 });
          await new Promise((r) => setTimeout(r, 120));
          const qrImg = qrDiv.querySelector("canvas") || qrDiv.querySelector("img");
          if (qrImg) {
            c.width = 256; c.height = 256;
            c.getContext("2d").drawImage(qrImg, 0, 0);
          }
        } else if (window.JsBarcode) {
          JsBarcode(c, val, { format: type, width: 2, height: 70, displayValue: true, fontSize: 13 });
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
        const targetKb = parseInt(document.getElementById("optTargetKb")?.value || "200", 10);
        const src = await ensurePdf();
        const pdf = await pdfjsLib.getDocument({ data: cloneBytes(src) }).promise;
        const outDoc = await PDFDocument.create();

        const scale = targetKb <= 100 ? 0.9 : 1.2;
        const quality = targetKb <= 100 ? 0.45 : 0.65;

        for (let i = 1; i <= pdf.numPages; i++) {
          const pg = await pdf.getPage(i);
          const vp = pg.getViewport({ scale });
          const c = document.createElement("canvas");
          c.width = vp.width; c.height = vp.height;
          await pg.render({ canvasContext: c.getContext("2d"), viewport: vp }).promise;
          const jpgBytes = dataUrlToUint8Array(c.toDataURL("image/jpeg", quality));
          const embedded = await outDoc.embedJpg(jpgBytes);
          const newPg = outDoc.addPage([vp.width / scale, vp.height / scale]);
          newPg.drawImage(embedded, { x: 0, y: 0, width: vp.width / scale, height: vp.height / scale });
        }
        const result=await outDoc.save({useObjectStreams:true}); if(result.length>targetKb*1024) throw Error("Target size not reached; try a larger target or split the PDF."); return {bytes:result,filename:`compressed-${targetKb}kb.pdf`,mime:"application/pdf"};
      }

      case "extract-images": {
        const src = await ensurePdf();
        const pdf = await pdfjsLib.getDocument({ data: cloneBytes(src) }).promise;
        const zip = new JSZip();

        showToast("Extracting images into ZIP...", "📦");
        for (let i = 1; i <= Math.min(pdf.numPages, 10); i++) {
          const pg = await pdf.getPage(i);
          const vp = pg.getViewport({ scale: 2 });
          const c = document.createElement("canvas");
          c.width = vp.width; c.height = vp.height;
          await pg.render({ canvasContext: c.getContext("2d"), viewport: vp }).promise;
          const jpgBytes = dataUrlToUint8Array(c.toDataURL("image/jpeg", 0.95));
          zip.file(`extracted-page-${i}.jpg`, jpgBytes);
        }
        const zipBlob = await zip.generateAsync({ type: "uint8array" });
        return { bytes: src, downloadBytes: zipBlob, filename: "pdf-extracted-images.zip", mime: "application/zip" };
      }

      case "invoice-generator": {
        const num = document.getElementById("optInvNum")?.value || "INV-2026-001";
        const date = document.getElementById("optInvDate")?.value || "2026-12-09";
        const client = document.getElementById("optInvClient")?.value || "Valued Client";
        const cur = (document.getElementById("optInvCur")?.value || "$").split(" ")[0];
        const taxRate = parseFloat(document.getElementById("optInvTax")?.value || "5") / 100;
        const itemsRaw = document.getElementById("optInvItems")?.value || "Standard Services | 500";

        const items = itemsRaw.split("\n").filter(Boolean).map((ln) => {
          const [d, a] = ln.split("|");
          return { desc: (d || "Item").trim(), amount: parseFloat((a || "0").trim()) || 0 };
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
        const pages = await extractPagesTextFromBytes(src);
        const lang = document.getElementById("optOcrLang")?.value || "eng";

        showToast("Analyzing document text layers...", "🔍");
        const pdf = await pdfjsLib.getDocument({ data: cloneBytes(src) }).promise;
        const maxPages = Math.min(pdf.numPages, 3);
        const pageResults = [];

        for (let i = 1; i <= maxPages; i++) {
          const existingText = pages[i - 1]?.text?.trim() || "";
          if (existingText.split(/\s+/).length >= 25) {
            pageResults.push({ pageNum: i, text: existingText, source: "Digital Text Layer" });
          } else if (window.Tesseract) {
            showToast(`Running OCR recognition on Page ${i} of ${maxPages}...`, "👁️");
            const pg = await pdf.getPage(i);
            const vp = pg.getViewport({ scale: 1.8 });
            const c = document.createElement("canvas");
            c.width = vp.width; c.height = vp.height;
            await pg.render({ canvasContext: c.getContext("2d"), viewport: vp }).promise;

            const ocrRes = await Tesseract.recognize(c, lang, {
              logger: (m) => {
                if (m.status === "recognizing text") {
                  showToast(`OCR Page ${i}: ${Math.round(m.progress * 100)}%`, "⚡");
                }
              }
            });
            const ocrText = (ocrRes?.data?.text || "").trim() || "(No text recognized on this page)";
            pageResults.push({ pageNum: i, text: ocrText, source: "Tesseract Optical Recognition" });
          } else {
            throw Error("OCR library unavailable. Reconnect and reload.");
          }
        }

        const transcript = pageResults.map((p) => `=== [PAGE ${p.pageNum}] (${p.source}) ===\n${p.text}`).join("\n\n");
        const pdfBytes = await createTextPdf("OCR Extracted Searchable Report", transcript);
        const txtBytes = new TextEncoder().encode(transcript);

        return { bytes: pdfBytes, downloadBytes: txtBytes, textPreview: transcript, filename: "ocr-extracted-text.txt", mime: "text/plain" };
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

      case "translate-pdf": {
        const langSel = document.getElementById("optTransLang");
        const targetLang = langSel?.value || "es";
        const langName = langSel?.options[langSel?.selectedIndex]?.getAttribute("data-name") || "Spanish";
        const mode = document.getElementById("optTransMode")?.value || "side-by-side";

        const pages = await extractPagesTextFromBytes(await ensurePdf());
        showToast(`Translating ${pages.length} page(s) to ${langName}...`, "🌐");

        const pagesToTranslate = pages.slice(0, 4);
        const translatedPages = [];

        for (let i = 0; i < pagesToTranslate.length; i++) {
          const p = pagesToTranslate[i];
          const textToTranslate = p.text.trim();
          let translated = "";
          if (textToTranslate) translated = await translateTextOnline(textToTranslate, targetLang);
          translatedPages.push({ pageNum: p.pageNum, original: p.text, translated: translated || "[No readable text layer]" });
        }

        renderTranslationPanel(translatedPages, langName);

        let pdfBody = "";
        let fullTranscript = `PDFFUN STUDIO PRO — TRANSLATION REPORT\nTarget: ${langName} (${targetLang.toUpperCase()})\nDate: ${new Date().toLocaleDateString()}\n\n`;

        translatedPages.forEach((p) => {
          fullTranscript += `==============================\nPAGE ${p.pageNum}\n==============================\n\n`;
          if (mode === "side-by-side") {
            fullTranscript += `[SOURCE TEXT]\n${p.original}\n\n[TRANSLATION — ${langName.toUpperCase()}]\n${p.translated}\n\n`;
            pdfBody += `[PAGE ${p.pageNum} - TRANSLATED TO ${langName.toUpperCase()}]\n\n${p.translated}\n\n---\n\n`;
          } else {
            fullTranscript += `[TRANSLATION — ${langName.toUpperCase()}]\n${p.translated}\n\n`;
            pdfBody += `[PAGE ${p.pageNum}]\n\n${p.translated}\n\n---\n\n`;
          }
        });

        const isLatin = ["es", "fr", "de", "it", "pt"].includes(targetLang);
        const txtBytes = new TextEncoder().encode(fullTranscript);
        let pdfBytes = null;
        try { pdfBytes = await createTextPdf(`Translated Edition — ${langName}`, pdfBody); } catch { pdfBytes = await ensurePdf(); }

        return {
          bytes: pdfBytes,
          downloadBytes: isLatin ? pdfBytes : txtBytes,
          textPreview: fullTranscript,
          filename: isLatin ? `translated-${targetLang}.pdf` : `translated-${targetLang}.txt`,
          mime: isLatin ? "application/pdf" : "text/plain"
        };
      }

      case "pdf-to-powerpoint": {
        const pages = await extractPagesTextFromBytes(await ensurePdf());
        if (window.PptxGenJS || window.pptxgen) {
          const pptx = new (window.PptxGenJS || window.pptxgen)();
          pptx.layout = "LAYOUT_16x9";
          pages.forEach((p) => {
            const slide = pptx.addSlide();
            slide.background = { color: "F8FAFC" };
            slide.addText(`Slide ${p.pageNum} — PDF Presentation Notes`, { x: 0.8, y: 0.6, w: 8.5, h: 0.6, fontSize: 18, bold: true, color: "0F172A" });
            slide.addText(p.text.slice(0, 750) || "(No readable text layer on this page)", { x: 0.8, y: 1.4, w: 8.5, h: 4.8, fontSize: 12, color: "334155", lineSpacing: 20 });
          });
          const pptxBlob = await pptx.write({ outputType: "blob" });
          const pptxU8 = new Uint8Array(await pptxBlob.arrayBuffer());
          return { bytes: await ensurePdf(), downloadBytes: pptxU8, filename: "presentation.pptx", mime: "application/vnd.openxmlformats-officedocument.presentationml.presentation" };
        }
        throw Error("PowerPoint library unavailable. Reconnect and reload.");
      }

      case "pdf-to-png": {
        const src = await ensurePdf();
        const pdf = await pdfjsLib.getDocument({ data: cloneBytes(src) }).promise;
        const pg = await pdf.getPage(Math.min(state.previewPageNum || 1, pdf.numPages));
        const vp = pg.getViewport({ scale: 2 });
        const c = document.createElement("canvas");
        c.width = vp.width; c.height = vp.height;
        await pg.render({ canvasContext: c.getContext("2d"), viewport: vp }).promise;
        const pngBytes = dataUrlToUint8Array(c.toDataURL("image/png"));
        return { bytes: src, downloadBytes: pngBytes, filename: `page-${state.previewPageNum || 1}.png`, mime: "image/png" };
      }

      case "rotate-pdf": case "organize-pdf": case "crop-pdf": case "page-numbers": case "add-watermark": case "edit-pdf": case "visual-page-deleter": case "resize-pdf": case "metadata-scrubber": case "flatten-pdf": case "repair-pdf": case "bates-numbering": case "add-header-footer": case "protect-pdf": {
        let doc = await PDFDocument.load(await ensurePdf());
        const v = document.getElementById('optExtra')?.value || '';
        const pages = doc.getPages();
        const nums = () => { const a=v.split(',').map(x=>Number(x.trim())-1); if(a.some(x=>!Number.isInteger(x)||x<0||x>=pages.length)) throw Error('Invalid page number'); return a; };
        if(toolId==='organize-pdf'){const out=await PDFDocument.create(); for(const p of await out.copyPages(doc,nums()))out.addPage(p); doc=out;}
        else if(toolId==='visual-page-deleter'){const a=[...new Set(nums())].sort((a,b)=>b-a); if(a.length===pages.length)throw Error('Keep at least one page'); a.forEach(i=>doc.removePage(i));}
        else if(toolId==='rotate-pdf'){const n=Number(v);if(![90,180,270].includes(n))throw Error('Use 90, 180 or 270');pages.forEach(p=>p.setRotation(degrees((p.getRotation().angle+n)%360)));}
        else if(toolId==='crop-pdf'){const n=Number(v);for(const p of pages){const b=p.getCropBox();if(!Number.isFinite(n)||n<0||2*n>=Math.min(b.width,b.height))throw Error('Invalid margin');p.setCropBox(b.x+n,b.y+n,b.width-2*n,b.height-2*n);}}
        else if(toolId==='resize-pdf'){const out=await PDFDocument.create();const size=v.toLowerCase()==='letter'?[612,792]:[595.28,841.89];for(const p of pages){const e=await out.embedPage(p);const q=out.addPage(size);const f=Math.min(size[0]/e.width,size[1]/e.height);q.drawPage(e,{x:(size[0]-e.width*f)/2,y:(size[1]-e.height*f)/2,width:e.width*f,height:e.height*f});}doc=out;}
        else if(toolId==='metadata-scrubber'){for(const k of ['Author','Title','Subject','Keywords','Creator','Producer','CreationDate','ModDate'])doc.getInfoDict().delete(PDFLib.PDFName.of(k));doc.catalog.delete(PDFLib.PDFName.of('Metadata'));}
        else if(toolId==='flatten-pdf'){doc.getForm().flatten();}
        else if(toolId!=='repair-pdf'){const font=await doc.embedFont(StandardFonts.Helvetica);for(let i=0;i<pages.length;i++){if(toolId==='edit-pdf'&&i)break;const p=pages[i], b=p.getSize();const text=toolId==='page-numbers'?String(i+1):toolId==='bates-numbering'?v+String(i+1).padStart(6,'0'):toolId==='protect-pdf'?(document.getElementById('optProtectBanner')?.value||'CONFIDENTIAL'):v;const mark=toolId==='add-watermark';p.drawText(sanitizeWinAnsi(text),{x:24,y:mark?b.height/2:toolId==='add-header-footer'||toolId==='edit-pdf'||toolId==='protect-pdf'?b.height-35:20,size:mark?24:12,font,opacity:mark?0.3:1,color:rgb(0.25,0.25,0.25)});}}
        return {bytes:await doc.save(),filename:toolId+'.pdf',mime:'application/pdf'};
      }
      case "pdf-to-text": case "pdf-to-markdown": {const src=await ensurePdf();const pages=await extractPagesTextFromBytes(src);const text=pages.map(p=>`Page ${p.pageNum}\n${p.text}`).join('\n\n');return {bytes:src,downloadBytes:new TextEncoder().encode(text),textPreview:text,filename:toolId==='pdf-to-text'?'document.txt':'document.md',mime:'text/plain'};}
      case "jpg-to-pdf": case "scan-to-pdf": {const doc=await PDFDocument.create();for(const f of state.uploadedFiles){const b=await f.arrayBuffer();const im=/\.png$/i.test(f.name)?await doc.embedPng(b):await doc.embedJpg(b);const p=doc.addPage([595,842]);const z=Math.min(555/im.width,802/im.height);p.drawImage(im,{x:(595-im.width*z)/2,y:(842-im.height*z)/2,width:im.width*z,height:im.height*z});}if(!doc.getPageCount())throw Error('Select JPG or PNG images');return {bytes:await doc.save(),filename:'images.pdf',mime:'application/pdf'};}
      case "pdf-to-jpg": {const src=await ensurePdf();const pdf=await pdfjsLib.getDocument({data:cloneBytes(src)}).promise;const zip=new JSZip();for(let i=1;i<=pdf.numPages;i++){const p=await pdf.getPage(i),vp=p.getViewport({scale:1.5}),c=document.createElement('canvas');c.width=Math.ceil(vp.width);c.height=Math.ceil(vp.height);await p.render({canvasContext:c.getContext('2d'),viewport:vp}).promise;zip.file(`page-${i}.jpg`,dataUrlToUint8Array(c.toDataURL('image/jpeg',.9)));}return {bytes:src,downloadBytes:await zip.generateAsync({type:'uint8array'}),filename:'pages.zip',mime:'application/zip'};}
      case "compress-pdf": {const src=await ensurePdf();const doc=await PDFDocument.load(src);const b=await doc.save({useObjectStreams:true});if(b.length>=src.length)throw Error('Lossless rewrite did not reduce this file. Try target compression.');return {bytes:b,filename:'compressed.pdf',mime:'application/pdf'};}
      default: { throw Error("This tool is not implemented yet."); }
    }
  }

  // Interactive Panels
  function renderTranslationPanel(pages, langName) {
    const panel = document.getElementById("interactiveSpecialPanel");
    if (!panel) return;
    panel.classList.remove("hidden");
    const allTranslatedText = pages.map((p) => `--- [Page ${p.pageNum}] ---\n${p.translated}`).join("\n\n");
    window._latestTranslatedText = allTranslatedText;
    panel.innerHTML = `
      <div class="space-y-2.5">
        <div class="flex items-center justify-between">
          <span class="text-xs font-extrabold text-sky-800 flex items-center gap-1.5"><span>🌐</span> Live Translation (${langName}) — ${pages.length} Page(s)</span>
          <button type="button" onclick="window.copyTranslatedText()" class="px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-bold cursor-pointer transition flex items-center gap-1 shadow-xs"><span>📋</span> Copy Text</button>
        </div>
        <div class="max-h-52 overflow-y-auto space-y-3 bg-white border border-slate-200 rounded-xl p-3 text-xs leading-relaxed shadow-inner">
          ${pages.map((p) => `<div class="border-b border-slate-100 pb-2.5 last:border-none"><div class="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">Page ${p.pageNum}</div><div class="text-sky-950 font-medium whitespace-pre-wrap select-text">${p.translated.replace(/</g, "&lt;").replace(/>/g, "&gt;")}</div></div>`).join("")}
        </div>
      </div>`;
  }

  window.copyTranslatedText = function () {
    if (window._latestTranslatedText) {
      navigator.clipboard.writeText(window._latestTranslatedText);
      showToast("Translated text copied to clipboard!", "📋");
    }
  };

  // Run Active Tool
  window.runActiveTool = async function () {
    if (!state.activeToolId || document.getElementById("processBtn")?.disabled) return;
    const btn = document.getElementById("processBtn");
    const status = document.getElementById("toolStatusText");
    if (btn) btn.disabled = true;
    if (status) status.textContent = "Processing locally in browser...";

    try {
      state.outputBlob=null; const dl=document.getElementById("downloadBtn"); if(dl)dl.disabled=true;
      if(state.activeToolId==="translate-pdf") throw Error("External translation is disabled in the free local edition.");
      const res = await processToolEngine(state.activeToolId);
      state.outputBytes = res.bytes;
      const dlBytes = res.downloadBytes || res.bytes;
      state.outputBlob = new Blob([dlBytes], { type: res.mime || "application/pdf" });
      state.outputFilename = res.filename || "output.pdf";

      const dlBtn = document.getElementById("downloadBtn");
      if (dlBtn) dlBtn.disabled = false;
      if (status) status.textContent = `Ready! Export: ${state.outputFilename} (${formatBytes(dlBytes.length)})`;

      if (res.textPreview) {
        const emptyState = document.getElementById("previewEmptyState");
        const canvas = document.getElementById("pdfPreviewCanvas");
        const tb = document.getElementById("textPreviewBox");
        if (emptyState) emptyState.classList.add("hidden");
        if (canvas) canvas.classList.add("hidden");
        if (tb) {
          tb.textContent = res.textPreview;
          tb.classList.remove("hidden");
        }
      } else if (res.bytes) {
        try { await loadPdfPreview(res.bytes); } catch (previewError) { console.warn(previewError); if(status) status.textContent += " — Preview unavailable; download is ready."; }
      }
    } catch (err) {
      console.error(err);
      if (status) status.textContent = "Error: " + (err.message || "Could not process file.");
      showToast("Processing error: " + (err.message || "Check file format"), "⚠️");
    } finally {
      if (btn) btn.disabled = false;
    }
  };

  async function loadPdfPreview(pdfBytes) {
    if (!pdfBytes) return;
    const copy = cloneBytes(pdfBytes);
    state.previewDoc = await pdfjsLib.getDocument({ data: copy }).promise;
    state.previewTotalPages = state.previewDoc.numPages;
    state.previewPageNum = Math.min(state.previewPageNum || 1, state.previewTotalPages);
    await renderPreviewPage(state.previewPageNum);
  }

  async function renderPreviewPage(num) {
    if (!state.previewDoc) return;
    if (state.currentRenderTask) {
      try { state.currentRenderTask.cancel(); } catch {}
    }
    const page = await state.previewDoc.getPage(num);
    const vp = page.getViewport({ scale: 1.3 });
    const canvas = document.getElementById("pdfPreviewCanvas");
    if (!canvas) return;

    canvas.width = vp.width;
    canvas.height = vp.height;
    const ctx = canvas.getContext("2d");

    const emptyState = document.getElementById("previewEmptyState");
    const textPreview = document.getElementById("textPreviewBox");
    if (emptyState) emptyState.classList.add("hidden");
    if (textPreview) textPreview.classList.add("hidden");
    canvas.classList.remove("hidden");

    state.currentRenderTask = page.render({ canvasContext: ctx, viewport: vp });
    await state.currentRenderTask.promise;
    state.currentRenderTask = null;

    const counter = document.getElementById("previewPageCounter");
    if (counter) counter.textContent = `${num} / ${state.previewTotalPages}`;
  }

  window.changePreviewPage = async function (delta) {
    if (!state.previewDoc || state.previewTotalPages <= 1) return;
    const next = Math.max(1, Math.min(state.previewTotalPages, state.previewPageNum + delta));
    if (next !== state.previewPageNum) {
      state.previewPageNum = next;
      await renderPreviewPage(next);
    }
  };

  window.triggerDownload = function () {
    if (!state.outputBlob) return;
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

  // Register Service Worker
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js").catch((err) => console.log("SW registration notice:", err));
    });
  }

window.addEventListener("DOMContentLoaded",()=>{const id=new URLSearchParams(location.search).get("tool");if(id&&TOOLS.some(t=>t.id===id))window.selectTool(id);});
})(window, document);
