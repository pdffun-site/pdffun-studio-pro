/**
 * PDFFun Studio Pro — Core 46-Tool Client-Side Processing Engine
 * 100% Private, Zero Cloud Uploads, In-Browser WebAssembly & Web APIs
 */
(function (window, document) {
  "use strict";

  // =========================================================
  // 1. FULL 46-TOOL DIRECTORY (Categorized for SEO & Navigation)
  // =========================================================
  const TOOLS = [
    {id: "pdf-to-text", name: "PDF to Text", cat: "convert-from", accept: ".pdf", accent: "bg-rose-50 text-rose-700 border-rose-200", desc: "Extract selectable text from PDF into a TXT file."},
    {id: "bates-numbering", name: "Bates Numbering", cat: "organize", accept: ".pdf", accent: "bg-rose-50 text-rose-700 border-rose-200", desc: "Add sequential document identifiers to PDF pages."},
    {id: "add-header-footer", name: "Add PDF Header", cat: "organize", accept: ".pdf", accent: "bg-rose-50 text-rose-700 border-rose-200", desc: "Add a custom text header to every PDF page."},

    // 1. Organize & Page Management (11)
    { id: "merge-pdf", name: "Merge PDF", cat: "organize", accept: ".pdf", multiple: true, accent: "bg-rose-50 text-rose-600 border-rose-200", desc: "Combine multiple PDF documents into a single organized file in seconds." },
    { id: "split-pdf", name: "Split PDF", cat: "organize", accept: ".pdf", accent: "bg-amber-50 text-amber-600 border-amber-200", desc: "Extract specific page ranges, odd/even pages, or split into separate PDFs." },
    { id: "organize-pdf", name: "Organize PDF", cat: "organize", accept: ".pdf", accent: "bg-blue-50 text-blue-600 border-blue-200", desc: "Reorder, duplicate, interleave, or insert blank spacer pages with custom sequences." },
    { id: "rotate-pdf", name: "Rotate PDF", cat: "organize", accept: ".pdf", accent: "bg-indigo-50 text-indigo-600 border-indigo-200", desc: "Permanently rotate all or specific odd/even pages by 90°, 180°, or 270°." },
    { id: "crop-pdf", name: "Crop PDF", cat: "organize", accept: ".pdf", accent: "bg-teal-50 text-teal-700 border-teal-200", desc: "Trim oversized margins uniformly from every page for cleaner printing." },
    { id: "page-numbers", name: "Page Numbers", cat: "organize", accept: ".pdf", accent: "bg-cyan-50 text-cyan-700 border-cyan-200", desc: "Stamp clean page numbers at bottom-center, bottom-right, or top positions." },
    { id: "add-watermark", name: "Add Watermark", cat: "organize", accept: ".pdf", accent: "bg-sky-50 text-sky-700 border-sky-200", desc: "Stamp custom diagonal or horizontal text watermarks with opacity control." },
    { id: "edit-pdf", name: "Add PDF Text", cat: "organize", accept: ".pdf", accent: "bg-emerald-50 text-emerald-700 border-emerald-200", desc: "Add a text note to the first page; does not edit existing text." },
    { id: "pdf-forms", name: "PDF Form Builder", cat: "organize", accept: ".pdf", accent: "bg-violet-50 text-violet-700 border-violet-200", desc: "Insert real interactive clickable AcroForm fillable text fields and checkboxes." },
    { id: "visual-page-deleter", name: "Delete PDF Pages", cat: "organize", accept: ".pdf", accent: "bg-red-50 text-red-700 border-red-200", desc: "Remove pages by page number." },
    { id: "resize-pdf", name: "Resize PDF Pages", cat: "organize", accept: ".pdf", accent: "bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200", desc: "Fit pages to A4 or Letter; interactive features may be lost." },

    // 2. Convert to PDF (6)
    { id: "jpg-to-pdf", name: "JPG to PDF", cat: "convert-to", accept: "image/jpeg,image/png,.jpg,.jpeg,.png", multiple: true, accent: "bg-amber-50 text-amber-600 border-amber-200", desc: "Convert JPG or PNG photos into a crisp multi-page PDF document." },
    { id: "word-to-pdf", name: "WORD to PDF", cat: "convert-to", accept: ".docx,.txt", accent: "bg-blue-50 text-blue-700 border-blue-200", desc: "Convert Word (.docx) or plain text files into clean typeset PDF pages." },
    { id: "powerpoint-to-pdf", name: "POWERPOINT to PDF", cat: "convert-to", accept: ".pptx,.txt", accent: "bg-orange-50 text-orange-700 border-orange-200", desc: "Convert PowerPoint (.pptx) decks into crisp widescreen 16:9 PDF slides." },
    { id: "excel-to-pdf", name: "EXCEL to PDF", cat: "convert-to", accept: ".xlsx,.xls,.csv", accent: "bg-emerald-50 text-emerald-700 border-emerald-200", desc: "Convert Excel (.xlsx) and CSV spreadsheets into clean landscape PDF tables." },
    { id: "html-to-pdf", name: "HTML to PDF", cat: "convert-to", accept: ".html,.htm,.txt", accent: "bg-rose-50 text-rose-600 border-rose-200", desc: "Parse HTML code or webpages into clean structured PDF documents with styling." },
    { id: "scan-to-pdf", name: "Scan to PDF", cat: "convert-to", accept: "image/*,.jpg,.jpeg,.png", multiple: true, accent: "bg-violet-50 text-violet-600 border-violet-200", desc: "Frame mobile camera receipts and ID scans onto uniform A4 sheets." },

    // 3. Convert from PDF (6)
    { id: "pdf-to-jpg", name: "PDF to JPG", cat: "convert-from", accept: ".pdf", accent: "bg-yellow-50 text-yellow-700 border-yellow-200", desc: "Render any PDF page into a high-DPI JPG image." },
    { id: "pdf-to-png", name: "PDF Page to PNG", cat: "convert-from", accept: ".pdf", accent: "bg-teal-50 text-teal-700 border-teal-200", desc: "Export a selected PDF page as PNG." },
    { id: "pdf-to-word", name: "PDF to WORD", cat: "convert-from", accept: ".pdf", accent: "bg-blue-50 text-blue-600 border-blue-200", desc: "Extract PDF text into an editable Microsoft Word (.doc) document." },
    { id: "pdf-to-powerpoint", name: "PDF Text to PowerPoint", cat: "convert-from", accept: ".pdf", accent: "bg-orange-50 text-orange-600 border-orange-200", desc: "Export extracted text into slides; original layout is not preserved." },
    { id: "pdf-to-excel", name: "PDF to EXCEL", cat: "convert-from", accept: ".pdf", accent: "bg-green-50 text-green-700 border-green-200", desc: "Extract tabular PDF rows directly into a real Excel (.xlsx) workbook." },
    { id: "pdf-to-markdown", name: "PDF to Markdown", cat: "convert-from", accept: ".pdf", accent: "bg-purple-50 text-purple-700 border-purple-200", desc: "Export PDF headings and paragraphs into clean Markdown (.md)." },

    // 4. Optimize, Repair & OCR (4)
    { id: "compress-pdf", name: "Lossless PDF Rewrite", cat: "optimize", accept: ".pdf", accent: "bg-green-50 text-green-600 border-green-200", desc: "Try to reduce file size using PDF object streams." },
    { id: "compress-target", name: "Compress PDF to Target Size", cat: "optimize", accept: ".pdf", accent: "bg-emerald-50 text-emerald-700 border-emerald-200", desc: "Attempt a target size by rasterizing pages; quality and selectable text may be lost." },
    { id: "repair-pdf", name: "PDF Structure Rewrite", cat: "optimize", accept: ".pdf", accent: "bg-lime-50 text-lime-700 border-lime-200", desc: "Rewrite a readable PDF; severely damaged files may fail." },
    { id: "ocr-pdf", name: "PDF OCR to Text", cat: "optimize", accept: ".pdf", accent: "bg-teal-50 text-teal-700 border-teal-200", desc: "Extract recognized text from the first three PDF pages." },

    // 5. Security, Stamping & Review (6)
    { id: "unlock-pdf", name: "Unlock PDF", cat: "security", accept: ".pdf", accent: "bg-teal-50 text-teal-700 border-teal-200", desc: "Rebuild an unrestricted local copy by clearing printing & copying restrictions." },
    { id: "protect-pdf", name: "Classification Stamp", cat: "security", accept: ".pdf", accent: "bg-red-50 text-red-600 border-red-200", desc: "Add a classification text stamp; does not encrypt." },
    { id: "sign-pdf", name: "Sign PDF / eSign", cat: "security", accept: ".pdf", accent: "bg-indigo-50 text-indigo-600 border-indigo-200", desc: "Attach a timestamped electronic signature verification certificate block." },
    { id: "draw-esign", name: "Hand-Drawn eSign", cat: "security", accept: ".pdf", accent: "bg-rose-50 text-rose-700 border-rose-200", desc: "Draw your real signature with mouse or touchscreen and stamp it onto any page." },
    { id: "redact-pdf", name: "Redact PDF", cat: "security", accept: ".pdf", accent: "bg-slate-100 text-slate-900 border-slate-300", desc: "Permanently cover sensitive regions with solid black redaction bars." },
    { id: "compare-pdf", name: "Compare PDF", cat: "security", accept: ".pdf", accent: "bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200", desc: "Diff two PDF versions page-by-page and generate an audit comparison report." },

    // 6. AI & Smart Document Intelligence (5)
    { id: "chat-with-pdf", name: "Chat with PDF", cat: "ai", accept: ".pdf", accent: "bg-purple-50 text-purple-700 border-purple-200", desc: "Ask questions to any PDF and get cited [Page X] answers + complete Q&A export." },
    { id: "ai-summarizer", name: "Extractive PDF Summary", cat: "ai", accept: ".pdf", accent: "bg-violet-50 text-violet-700 border-violet-200", desc: "Create a heuristic summary of document text." },
    { id: "translate-pdf", name: "Translate PDF Text", cat: "ai", accept: ".pdf", accent: "bg-sky-50 text-sky-700 border-sky-200", desc: "Translate extracted text using an external service with consent." },
    { id: "pdf-to-audio", name: "PDF to Audio Reader", cat: "ai", accept: ".pdf", accent: "bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200", desc: "Listen to any PDF read aloud with adjustable voice speed (0.75x–2x) & script export." },
    { id: "workflows", name: "Automated Workflows", cat: "ai", accept: ".pdf", multiple: true, accent: "bg-rose-50 text-rose-700 border-rose-200", desc: "Chain Merge + Watermark + Page Numbers in a single automated browser run." },

    // 7. Free Generators & High-Demand Tools (8)
    { id: "barcode-generator", name: "Barcode & QR Code PDF Maker", cat: "generators", accept: ".pdf", accent: "bg-indigo-50 text-indigo-700 border-indigo-200", desc: "Generate printable Code128, EAN13 barcodes and 2D QR codes on ready-to-print PDF sheets." },
    { id: "extract-images", name: "PDF Pages to Image ZIP", cat: "generators", accept: ".pdf", accent: "bg-amber-50 text-amber-700 border-amber-200", desc: "Render up to ten PDF pages as JPG images in a ZIP." },
    { id: "invoice-generator", name: "Invoice & Receipt Maker", cat: "generators", accept: ".pdf", accent: "bg-emerald-50 text-emerald-800 border-emerald-200", desc: "Generate clean professional PDF invoices with auto tax, subtotals, and client details." },
    { id: "flatten-pdf", name: "Flatten PDF Forms", cat: "generators", accept: ".pdf", accent: "bg-indigo-50 text-indigo-700 border-indigo-200", desc: "Flatten interactive form fields; not secure redaction." },
    { id: "pdf-grayscale", name: "PDF to Grayscale", cat: "generators", accept: ".pdf", accent: "bg-slate-100 text-slate-800 border-slate-300", desc: "Convert color PDFs to crisp black & white ink-saver mode for printing." },
    { id: "pdf-dark-mode", name: "PDF Dark Mode", cat: "generators", accept: ".pdf", accent: "bg-zinc-900 text-amber-300 border-zinc-700", desc: "Invert bright white pages into Eye-Care Charcoal, OLED Black, or Night Sepia." },
    { id: "nup-pdf", name: "N-Up Handout Maker", cat: "generators", accept: ".pdf", accent: "bg-cyan-50 text-cyan-700 border-cyan-200", desc: "Place 2-in-1 or 4-in-1 slides per A4 sheet with crisp grid borders for student handouts." },
    { id: "metadata-scrubber", name: "Remove Common PDF Metadata", cat: "generators", accept: ".pdf", accent: "bg-amber-50 text-amber-700 border-amber-200", desc: "Remove common document metadata fields, not all hidden content." }
  ].filter(t => ["add-header-footer", "add-watermark", "ai-summarizer", "barcode-generator", "bates-numbering", "compress-pdf", "compress-target", "crop-pdf", "edit-pdf", "extract-images", "flatten-pdf", "invoice-generator", "jpg-to-pdf", "merge-pdf", "metadata-scrubber", "ocr-pdf", "organize-pdf", "page-numbers", "pdf-to-jpg", "pdf-to-markdown", "pdf-to-png", "pdf-to-powerpoint", "pdf-to-text", "protect-pdf", "repair-pdf", "resize-pdf", "rotate-pdf", "scan-to-pdf", "split-pdf", "visual-page-deleter"].includes(t.id) && !["extract-images", "scan-to-pdf", "repair-pdf", "protect-pdf"].includes(t.id));

  // Application Global State
  const state = {
    activeToolId: "merge-pdf",
    uploadedFiles: [],
    uploadedPdfBytes: null,
    secondaryPdfBytes: null,
    outputBytes: null,
    outputBlob: null,
    outputFilename: "output.pdf",
    previewDoc: null,
    previewPageNum: 1,
    previewTotalPages: 0,
    currentRenderTask: null,
    chatHistory: [],
    visualPages: [],
    sigDataUrl: null,
    audioPagesText: "",
    audioUtterance: null
  };

  // Helper Utilities
  function showToast(msg, icon = "⚡") {
    const el = document.getElementById("toastBanner");
    if (!el) return;
    const iconEl = document.getElementById("toastIcon");
    const textEl = document.getElementById("toastText");
    if (iconEl) iconEl.textContent = icon;
    if (textEl) textEl.textContent = msg;
    el.classList.remove("hidden");
    clearTimeout(window._toastTimer);
    window._toastTimer = setTimeout(() => el.classList.add("hidden"), 3200);
  }

  function cloneBytes(u8) {
    if (!u8) return null;
    return new Uint8Array(u8.slice ? u8.slice(0) : u8);
  }

  function sanitizeWinAnsi(str) {
    return String(str || "")
      .replace(/[^\x20-\x7E\xA0-\xFF\n\r\t]/g, " ")
      .replace(/\r/g, "");
  }

  function dataUrlToUint8Array(dataUrl) {
    const base64 = dataUrl.split(",")[1] || "";
    const bin = atob(base64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function formatBytes(n) {
    if (!n || n < 1024) return (n || 0) + " B";
    if (n < 1048576) return (n / 1024).toFixed(1) + " KB";
    return (n / 1048576).toFixed(2) + " MB";
  }

  function wrapText(text, maxChars = 84) {
    const lines = [];
    const paragraphs = sanitizeWinAnsi(text).split("\n");
    for (const p of paragraphs) {
      if (!p.trim()) {
        lines.push("");
        continue;
      }
      const words = p.split(/\s+/);
      let cur = "";
      for (const w of words) {
        if ((cur + " " + w).trim().length > maxChars) {
          if (cur) lines.push(cur);
          cur = w;
        } else {
          cur = (cur + " " + w).trim();
        }
      }
      if (cur) lines.push(cur);
    }
    return lines;
  }

  async function createTextPdf(title, bodyText, landscape = false) {
    const { PDFDocument, StandardFonts, rgb } = window.PDFLib;
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);
    const pageW = landscape ? 842 : 595;
    const pageH = landscape ? 595 : 842;
    const lines = wrapText(bodyText, landscape ? 112 : 80);

    let page = doc.addPage([pageW, pageH]);
    let y = pageH - 52;
    page.drawText(sanitizeWinAnsi(title), { x: 44, y, size: 16, font: bold, color: rgb(0.1, 0.12, 0.18) });
    y -= 26;

    for (const line of lines) {
      if (y < 48) {
        page = doc.addPage([pageW, pageH]);
        y = pageH - 48;
      }
      page.drawText(line, { x: 44, y, size: 10, font, color: rgb(0.2, 0.22, 0.28) });
      y -= 14;
    }
    return new Uint8Array(await doc.save());
  }

  async function createSampleMultiPagePdf(title = "PDFFun Studio Pro Sample Document") {
    const body = `Welcome to PDFFun Studio Pro — 100% Private In-Browser Document Engine.\n\nKey Advantages:\n• Zero Cloud Uploads: Files never leave your local browser RAM.\n• Blazing Fast: Processed using WebAssembly and Web Standards.\n• Complete Utility Suite: 46 Pro Tools with unlimited access & zero paywalls.\n\nSample Section 1: Financial & Legal Compliance\nAll document operations comply with modern privacy regulations including GDPR, HIPAA, and CCPA.\n\nSample Section 2: Technical Specifications\nStandard PDF ISO 32000-1 document stream with active text layers, standard typography, and clean metadata.`;
    return await createTextPdf(title, body);
  }

  async function extractPagesTextFromBytes(pdfBytes) {
    const copy = cloneBytes(pdfBytes);
    const pdf = await window.pdfjsLib.getDocument({ data: copy }).promise;
    const out = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      const p = await pdf.getPage(i);
      const content = await p.getTextContent();
      const txt = content.items.map((it) => it.str).join(" ").replace(/\s+/g, " ").trim();
      out.push({ pageNum: i, text: txt });
    }
    return out;
  }

  // Statistical NLP Summarizer
  function extractSmartSummary(text, maxSentences = 6) {
    if (!text || !text.trim()) return { summary: "No readable text detected.", keywords: [], wordCount: 0, readTime: "0 min" };
    const clean = text.replace(/\s+/g, " ").trim();
    const words = clean.toLowerCase().match(/\b[a-z]{3,}\b/g) || [];
    const wordCount = words.length;
    const readTime = Math.max(1, Math.ceil(wordCount / 200)) + " min read";

    const stopWords = new Set(["the","and","for","that","this","with","you","are","from","have","not","was","all","they","will","can","would","there","their","what","about","which","when","make","like","time","just","know","take","people","into","year","your","good","some","could","them","see","other","than","then","now","look","only","come","its","over","think","also","back","after","use","two","how","our","work","first","well","way","even","new","want","because","any","these","give","day","most","been","were","much","more","here"]);
    const freq = {};
    words.forEach((w) => {
      if (!stopWords.has(w)) freq[w] = (freq[w] || 0) + 1;
    });

    const keywords = Object.entries(freq).sort((a, b) => b[1] - a[1]).slice(0, 6).map((e) => `${e[0]} (${e[1]}x)`);
    const rawSentences = clean.split(/(?<=[.!?])\s+/).filter((s) => s.length >= 25 && s.length <= 420);
    if (rawSentences.length <= maxSentences) {
      return { summary: rawSentences.map((s, i) => `${i + 1}. ${s}`).join("\n\n"), keywords, wordCount, readTime };
    }

    const scored = rawSentences.map((s, idx) => {
      const sWords = s.toLowerCase().match(/\b[a-z]{3,}\b/g) || [];
      let score = 0;
      sWords.forEach((w) => { score += (freq[w] || 0); });
      const posBoost = idx < 3 ? 1.3 : (idx > rawSentences.length - 3 ? 1.15 : 1.0);
      const finalScore = (score / Math.sqrt(Math.max(1, sWords.length))) * posBoost;
      return { text: s, score: finalScore, idx };
    });

    const top = scored.sort((a, b) => b.score - a.score).slice(0, maxSentences).sort((a, b) => a.idx - b.idx);
    const summary = top.map((item, i) => `${i + 1}. ${item.text}`).join("\n\n");
    return { summary, keywords, wordCount, readTime };
  }

  // Neural Translation Helper
  async function translateTextOnline() { throw Error("Translation is disabled."); }

  // Presets
  window.updateProtectPreset = function (val) {
    const inp = document.getElementById("optProtectBanner");
    if (!inp) return;
    const presets = {
      confidential: "CONFIDENTIAL — INTERNAL USE ONLY",
      restricted: "RESTRICTED — DO NOT DISTRIBUTE",
      topsecret: "TOP SECRET / CLASSIFIED",
      privileged: "LEGAL PRIVILEGED & PRIVATE",
      custom: inp.value
    };
    if (presets[val]) inp.value = presets[val];
  };

  // Export to global scope
  window.PDFFun = {
    TOOLS,
    state,
    showToast,
    cloneBytes,
    sanitizeWinAnsi,
    dataUrlToUint8Array,
    formatBytes,
    wrapText,
    createTextPdf,
    createSampleMultiPagePdf,
    extractPagesTextFromBytes,
    extractSmartSummary,
    translateTextOnline
  };

})(window, document);
