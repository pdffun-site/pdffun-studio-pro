/**
 * PDFFun Studio Pro — Client-side PDF catalog and shared helpers
 * 100% Private, Zero Cloud Uploads, In-Browser WebAssembly & Web APIs
 */
(function (window, document) {
  "use strict";

  const TOOLS = [
    {id: "pdf-to-text", name: "PDF to Text", cat: "convert-from", accept: ".pdf", accent: "bg-rose-50 text-rose-700 border-rose-200", desc: "Extract selectable text from PDF into a TXT file."},
    {id: "bates-numbering", name: "Bates Numbering", cat: "organize", accept: ".pdf", accent: "bg-rose-50 text-rose-700 border-rose-200", desc: "Add sequential document identifiers to PDF pages."},
    {id: "add-header-footer", name: "Add PDF Header", cat: "organize", accept: ".pdf", accent: "bg-rose-50 text-rose-700 border-rose-200", desc: "Add a custom text header to every PDF page."},
    { id: "merge-pdf", name: "Merge PDF", cat: "organize", accept: ".pdf", multiple: true, accent: "bg-rose-50 text-rose-600 border-rose-200", desc: "Combine multiple PDF documents into a single organized file." },
    { id: "split-pdf", name: "Split PDF", cat: "organize", accept: ".pdf", accent: "bg-amber-50 text-amber-600 border-amber-200", desc: "Save a selection of pages, ranges, or all odd or even pages as a new PDF." },
    { id: "organize-pdf", name: "Organize PDF", cat: "organize", accept: ".pdf", accent: "bg-blue-50 text-blue-600 border-blue-200", desc: "Build a PDF in a custom page order, with optional repeated pages." },
    { id: "rotate-pdf", name: "Rotate PDF", cat: "organize", accept: ".pdf", accent: "bg-indigo-50 text-indigo-600 border-indigo-200", desc: "Permanently rotate all pages by 90°, 180°, or 270°." },
    { id: "crop-pdf", name: "Crop PDF", cat: "organize", accept: ".pdf", accent: "bg-teal-50 text-teal-700 border-teal-200", desc: "Trim oversized margins uniformly from every page for cleaner printing." },
    { id: "page-numbers", name: "Page Numbers", cat: "organize", accept: ".pdf", accent: "bg-cyan-50 text-cyan-700 border-cyan-200", desc: "Stamp clean page numbers in a selected position." },
    { id: "add-watermark", name: "Add Watermark", cat: "organize", accept: ".pdf", accent: "bg-sky-50 text-sky-700 border-sky-200", desc: "Stamp custom text across the center of each page." },
    { id: "edit-pdf", name: "Add PDF Text", cat: "organize", accept: ".pdf", accent: "bg-emerald-50 text-emerald-700 border-emerald-200", desc: "Add a text note to the first page; does not edit existing text." },
    { id: "visual-page-deleter", name: "Delete PDF Pages", cat: "organize", accept: ".pdf", accent: "bg-red-50 text-red-700 border-red-200", desc: "Remove pages by page number." },
    { id: "resize-pdf", name: "Resize PDF Pages", cat: "organize", accept: ".pdf", accent: "bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200", desc: "Fit pages to A4 or Letter; interactive features may be lost." },
    { id: "jpg-to-pdf", name: "JPG to PDF", cat: "convert-to", input: "image", accept: "image/jpeg,image/png,.jpg,.jpeg,.png", multiple: true, accent: "bg-amber-50 text-amber-600 border-amber-200", desc: "Convert JPG or PNG photos into a crisp multi-page PDF document." },
    { id: "pdf-to-jpg", name: "PDF to JPG", cat: "convert-from", accept: ".pdf", accent: "bg-yellow-50 text-yellow-700 border-yellow-200", desc: "Export all PDF pages as individual JPG images in a ZIP." },
    { id: "pdf-to-png", name: "PDF Page to PNG", cat: "convert-from", accept: ".pdf", accent: "bg-teal-50 text-teal-700 border-teal-200", desc: "Export a selected PDF page as PNG." },
    { id: "pdf-to-powerpoint", name: "PDF Text to PowerPoint", cat: "convert-from", accept: ".pdf", accent: "bg-orange-50 text-orange-600 border-orange-200", desc: "Export extracted text into slides; original layout is not preserved." },
    { id: "pdf-to-markdown", name: "PDF to Markdown", cat: "convert-from", accept: ".pdf", accent: "bg-purple-50 text-purple-700 border-purple-200", desc: "Export PDF headings and paragraphs into clean Markdown (.md)." },
    { id: "compress-pdf", name: "Lossless PDF Rewrite", cat: "optimize", accept: ".pdf", accent: "bg-green-50 text-green-600 border-green-200", desc: "Try to reduce file size using PDF object streams." },
    { id: "compress-target", name: "Compress PDF to Target Size", cat: "optimize", accept: ".pdf", accent: "bg-emerald-50 text-emerald-700 border-emerald-200", desc: "Attempt a target size by rasterizing pages; quality and selectable text may be lost." },
    { id: "ocr-pdf", name: "PDF OCR to Text", cat: "optimize", accept: ".pdf", accent: "bg-teal-50 text-teal-700 border-teal-200", desc: "Extract recognized text from the first three PDF pages." },
    { id: "ai-summarizer", name: "Extractive PDF Summary", cat: "ai", accept: ".pdf", accent: "bg-violet-50 text-violet-700 border-violet-200", desc: "Create a heuristic summary of document text." },
    { id: "barcode-generator", name: "Barcode & QR Code PDF Maker", cat: "generators", accept: "", input: "none", accent: "bg-indigo-50 text-indigo-700 border-indigo-200", desc: "Generate printable Code128, EAN13 barcodes and 2D QR codes on ready-to-print PDF sheets." },
    { id: "invoice-generator", name: "Invoice & Receipt Maker", cat: "generators", accept: "", input: "none", accent: "bg-emerald-50 text-emerald-800 border-emerald-200", desc: "Generate clean professional PDF invoices with auto tax, subtotals, and client details." },
    { id: "flatten-pdf", name: "Flatten PDF Forms", cat: "generators", accept: ".pdf", accent: "bg-indigo-50 text-indigo-700 border-indigo-200", desc: "Flatten interactive form fields; not secure redaction." },
    { id: "metadata-scrubber", name: "Remove Common PDF Metadata", cat: "security", accept: ".pdf", accent: "bg-amber-50 text-amber-700 border-amber-200", desc: "Remove common document metadata fields, not all hidden content." },
    { id: "reverse-pdf", name: "Reverse PDF Pages", cat: "organize", accept: ".pdf", accent: "bg-indigo-50 text-indigo-700 border-indigo-200", desc: "Reverse the page order of a PDF." },
    { id: "interleave-pdfs", name: "Interleave PDFs", cat: "organize", accept: ".pdf", accent: "bg-indigo-50 text-indigo-700 border-indigo-200", desc: "Alternate pages across multiple PDFs, retaining any pages left over.", multiple: true },
    { id: "split-pages-zip", name: "PDF Pages to ZIP", cat: "organize", accept: ".pdf", accent: "bg-indigo-50 text-indigo-700 border-indigo-200", desc: "Save every page as an individual PDF in a single ZIP archive." },
    { id: "insert-blank-pages", name: "Insert Blank PDF Pages", cat: "organize", accept: ".pdf", accent: "bg-indigo-50 text-indigo-700 border-indigo-200", desc: "Insert a matching blank sheet after each page you specify." },
    { id: "duplicate-pages", name: "Duplicate PDF Pages", cat: "organize", accept: ".pdf", accent: "bg-indigo-50 text-indigo-700 border-indigo-200", desc: "Repeat each selected page directly after its original." },
    { id: "two-up-pdf", name: "Two-Up PDF Handout", cat: "organize", accept: ".pdf", accent: "bg-indigo-50 text-indigo-700 border-indigo-200", desc: "Place two PDF pages side by side on each landscape A4 sheet." },
    { id: "blank-pdf", name: "Blank PDF Maker", cat: "generators", accept: "", accent: "bg-teal-50 text-teal-700 border-teal-200", desc: "Create a blank PDF using a chosen page size, orientation and page count.", input: "none" },
    { id: "text-to-pdf", name: "Text File to PDF", cat: "convert-to", accept: ".txt,text/plain", accent: "bg-cyan-50 text-cyan-700 border-cyan-200", desc: "Typeset a plain text file into a downloadable PDF.", input: "text" },
    { id: "combine-text-files", name: "Combine Text Files", cat: "generators", accept: ".txt,text/plain", accent: "bg-teal-50 text-teal-700 border-teal-200", desc: "Join several text files with filename headings in one TXT output.", input: "text", multiple: true },
    { id: "normalize-text", name: "Clean Text Whitespace", cat: "generators", accept: ".txt,text/plain", accent: "bg-teal-50 text-teal-700 border-teal-200", desc: "Trim line endings and collapse repeated spaces and blank lines in a text file.", input: "text" },
    { id: "pdf-to-json", name: "PDF Text to JSON", cat: "convert-from", accept: ".pdf", accent: "bg-amber-50 text-amber-700 border-amber-200", desc: "Export selectable text and page numbers as structured JSON." },
    { id: "pdf-to-html", name: "PDF Text to HTML", cat: "convert-from", accept: ".pdf", accent: "bg-amber-50 text-amber-700 border-amber-200", desc: "Turn selectable text into a standalone HTML reading document grouped by page." },
    { id: "pdf-to-webp", name: "PDF Page to WebP", cat: "convert-from", accept: ".pdf", accent: "bg-amber-50 text-amber-700 border-amber-200", desc: "Render one page to a WebP image suitable for the web." },
    { id: "pdf-grayscale", name: "Grayscale PDF", cat: "optimize", accept: ".pdf", accent: "bg-emerald-50 text-emerald-700 border-emerald-200", desc: "Create a grayscale copy as page images. Selectable text is removed." },
    { id: "pdf-invert-colors", name: "Invert PDF Colors", cat: "optimize", accept: ".pdf", accent: "bg-emerald-50 text-emerald-700 border-emerald-200", desc: "Create a color-inverted copy for dark reading. Selectable text is removed." },
    { id: "rasterize-pdf", name: "Rasterize PDF Pages", cat: "security", accept: ".pdf", accent: "bg-violet-50 text-violet-700 border-violet-200", desc: "Create a new PDF from rendered page images, without copying interactive objects." },
    { id: "pdf-page-report", name: "PDF Page Size Report", cat: "security", accept: ".pdf", accent: "bg-violet-50 text-violet-700 border-violet-200", desc: "List each page’s visible dimensions, orientation and rotation in CSV." },
    { id: "pdf-metadata-report", name: "PDF Metadata Report", cat: "security", accept: ".pdf", accent: "bg-violet-50 text-violet-700 border-violet-200", desc: "Inspect document properties such as title, author and creation date." },
    { id: "pdf-link-report", name: "PDF Link Report", cat: "security", accept: ".pdf", accent: "bg-violet-50 text-violet-700 border-violet-200", desc: "List link annotation destinations and the pages where they appear." },
    { id: "pdf-form-report", name: "PDF Form Report", cat: "security", accept: ".pdf", accent: "bg-violet-50 text-violet-700 border-violet-200", desc: "List field names and types without exporting the entered values." },
    { id: "pdf-safety-report", name: "PDF Security Inspection", cat: "security", accept: ".pdf", accent: "bg-violet-50 text-violet-700 border-violet-200", desc: "Check for document actions, JavaScript indicators, attachments and forms." },
    { id: "file-checksum", name: "File SHA-256 Checksum", cat: "security", accept: "", accent: "bg-violet-50 text-violet-700 border-violet-200", desc: "Generate a SHA-256 fingerprint of any file for integrity comparisons.", input: "any" },
    { id: "compare-pdf-text", name: "Compare PDF Text", cat: "ai", accept: ".pdf", accent: "bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200", desc: "Compare selectable text page by page and report changed or missing text.", multiple: true },
    { id: "pdf-text-statistics", name: "PDF Text Statistics", cat: "ai", accept: ".pdf", accent: "bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200", desc: "Count selectable words and characters per page and across the document." },
    { id: "edit-pdf-metadata", name: "Edit PDF Metadata", cat: "organize", desc: "Update the document title and author without editing page content.", accept: ".pdf", accent: "bg-indigo-50 text-indigo-700 border-indigo-200" },
    { id: "pdf-page-labels", name: "Set PDF Page Labels", cat: "organize", desc: "Set the prefix and starting number shown in supported PDF viewers.", accept: ".pdf", accent: "bg-indigo-50 text-indigo-700 border-indigo-200" },
    { id: "attach-pdf-files", name: "Attach Files to PDF", cat: "organize", desc: "Select the base PDF first, then files to embed as PDF attachments.", accept: "", accent: "bg-indigo-50 text-indigo-700 border-indigo-200", input: "any", multiple: true },
    { id: "extract-pdf-attachments", name: "Extract PDF Attachments", cat: "convert-from", desc: "Download the files embedded in a PDF as a ZIP archive.", accept: ".pdf", accent: "bg-indigo-50 text-indigo-700 border-indigo-200" },
    { id: "fill-pdf-form", name: "Fill PDF Form from JSON", cat: "organize", desc: "Fill existing text fields, checkboxes, and choice fields using a JSON object.", accept: ".pdf", accent: "bg-indigo-50 text-indigo-700 border-indigo-200" },
    { id: "export-pdf-form-values", name: "Export PDF Form Values", cat: "convert-from", desc: "Save supported form field names and their entered values as JSON.", accept: ".pdf", accent: "bg-indigo-50 text-indigo-700 border-indigo-200" },
    { id: "remove-pdf-links", name: "Remove PDF Link Annotations", cat: "security", desc: "Remove clickable PDF link annotations while retaining visible page content.", accept: ".pdf", accent: "bg-indigo-50 text-indigo-700 border-indigo-200" },
    { id: "pdf-booklet", name: "PDF Booklet Layout", cat: "organize", desc: "Impose PDF pages as images on duplex landscape A4 sheets in booklet order.", accept: ".pdf", accent: "bg-indigo-50 text-indigo-700 border-indigo-200" },
    { id: "pdf-poster", name: "PDF Poster Tiles", cat: "organize", desc: "Render one PDF page as four printable A4 tiles.", accept: ".pdf", accent: "bg-indigo-50 text-indigo-700 border-indigo-200" },
    { id: "remove-blank-pdf-pages", name: "Remove Blank PDF Pages", cat: "organize", desc: "Remove pages that render as nearly pure white while keeping other pages intact.", accept: ".pdf", accent: "bg-indigo-50 text-indigo-700 border-indigo-200" },
    { id: "export-pdf-bookmarks", name: "Export PDF Bookmarks", cat: "convert-from", desc: "Export bookmark titles, nesting depth and resolved page numbers as JSON.", accept: ".pdf", accent: "bg-indigo-50 text-indigo-700 border-indigo-200" },
    { id: "pdf-contact-sheet", name: "PDF Thumbnail Contact Sheet", cat: "convert-from", desc: "Create one PNG overview of the first 24 PDF pages.", accept: ".pdf", accent: "bg-indigo-50 text-indigo-700 border-indigo-200" },
    { id: "expand-pdf-margins", name: "Expand PDF Margins", cat: "organize", desc: "Add white space around each edge of every page. The result is an image-based PDF.", accept: ".pdf", accent: "bg-indigo-50 text-indigo-700 border-indigo-200" },
    { id: "pad-pdf-page-count", name: "Pad PDF Page Count", cat: "organize", desc: "Append blank pages so the page count is a multiple you choose.", accept: ".pdf", accent: "bg-indigo-50 text-indigo-700 border-indigo-200" },
    { id: "group-pdf-orientation", name: "Group PDF Pages by Orientation", cat: "organize", desc: "Sort portrait, landscape, and square pages into separate PDFs in one ZIP.", accept: ".pdf", accent: "bg-indigo-50 text-indigo-700 border-indigo-200" },
    { id: "split-pdf-batches", name: "Split PDF into Batches", cat: "organize", desc: "Split consecutive pages into equally sized PDF batches and download them as a ZIP.", accept: ".pdf", accent: "bg-indigo-50 text-indigo-700 border-indigo-200" },
    { id: "split-pdf-bookmarks", name: "Split PDF at Bookmarks", cat: "organize", desc: "Create one PDF per section using page destinations of top-level bookmarks.", accept: ".pdf", accent: "bg-indigo-50 text-indigo-700 border-indigo-200" },
    { id: "reset-pdf-form", name: "Clear PDF Form Fields", cat: "organize", desc: "Clear supported editable form fields while preserving the interactive form.", accept: ".pdf", accent: "bg-indigo-50 text-indigo-700 border-indigo-200" },
    { id: "overlay-pdf-letterhead", name: "Apply PDF Letterhead", cat: "organize", desc: "Place the first page of a second PDF behind every page of the first PDF. The output is image-based.", accept: ".pdf", accent: "bg-indigo-50 text-indigo-700 border-indigo-200", multiple: true },
    { id: "lined-paper-pdf", name: "Printable Lined Paper", cat: "generators", desc: "Generate an A4 writing sheet with adjustable line spacing.", accept: "", accent: "bg-indigo-50 text-indigo-700 border-indigo-200", input: "none" },
    { id: "graph-paper-pdf", name: "Printable Graph Paper", cat: "generators", desc: "Generate an A4 square grid with adjustable spacing.", accept: "", accent: "bg-indigo-50 text-indigo-700 border-indigo-200", input: "none" },
    { id: "csv-to-pdf", name: "CSV Table to PDF", cat: "convert-to", desc: "Create a printable table from a comma-separated file. Column headers repeat on each landscape page.", accept: ".csv,text/csv", accent: "bg-indigo-50 text-indigo-700 border-indigo-200", input: "text" },
    { id: "image-to-webp", name: "JPG or PNG to WebP", cat: "convert-to", desc: "Encode a JPG or PNG image as WebP with adjustable quality.", accept: ".jpg,.jpeg,.png", accent: "bg-indigo-50 text-indigo-700 border-indigo-200", input: "image" },
    { id: "photo-grid-pdf", name: "Photo Contact Sheet PDF", cat: "convert-to", desc: "Arrange up to six photos per printable A4 page with consistent spacing.", accept: ".jpg,.jpeg,.png", accent: "bg-indigo-50 text-indigo-700 border-indigo-200", input: "image", multiple: true },
    { id: "compare-pdf-visually", name: "Compare PDF Pages Visually", cat: "ai", desc: "Compare rendered pages and download marked differences and a CSV summary.", accept: ".pdf", accent: "bg-indigo-50 text-indigo-700 border-indigo-200", multiple: true },
    { id: "stack-pdf-pages-image", name: "Stack PDF Pages into One PNG", cat: "convert-from", desc: "Combine up to 30 PDF pages into a single tall PNG for sharing.", accept: ".pdf", accent: "bg-indigo-50 text-indigo-700 border-indigo-200" },
    { id: "split-pdf-spreads", name: "Split PDF Spreads Left and Right", cat: "organize", desc: "Cut each displayed page into left and right halves and save them as an image-based PDF.", accept: ".pdf", accent: "bg-indigo-50 text-indigo-700 border-indigo-200" },
    { id: "find-pdf-text", name: "Find PDF Text and Export Matches", cat: "ai", desc: "Find occurrences of a phrase in selectable text and export page numbers and context to CSV.", accept: ".pdf", accent: "bg-indigo-50 text-indigo-700 border-indigo-200" },
    { id: "image-only-pdf-pages", name: "Find PDF Pages That May Need OCR", cat: "ai", desc: "Report pages that contain rendered images and lack selectable text.", accept: ".pdf", accent: "bg-indigo-50 text-indigo-700 border-indigo-200" },
    { id: "assemble-duplex-pdf", name: "Assemble Duplex PDF Scans", cat: "organize", desc: "Combine front scans in order with back scans stored in reverse sheet order.", accept: ".pdf", accent: "bg-indigo-50 text-indigo-700 border-indigo-200", multiple: true },
    { id: "split-pdf-blank-separators", name: "Split PDF at Blank Separators", cat: "organize", desc: "Separate scanned documents at visually blank pages and download the sections as a ZIP.", accept: ".pdf", accent: "bg-indigo-50 text-indigo-700 border-indigo-200" },
    { id: "stamp-pdf-image", name: "Stamp an Image on PDF Pages", cat: "organize", desc: "Place a small JPG or PNG in the lower-right crop-box corner of every PDF page.", accept: ".pdf,.jpg,.jpeg,.png", accent: "bg-indigo-50 text-indigo-700 border-indigo-200", input: "any", multiple: true },
    { id: "add-pdf-bookmarks", name: "Set PDF Bookmarks", cat: "organize", desc: "Replace the document outline with bookmarks from page numbers and titles.", accept: ".pdf", accent: "bg-indigo-50 text-indigo-700 border-indigo-200" },
    { id: "make-pdf-form", name: "Make a Fillable PDF Form", cat: "generators", desc: "Generate a fillable PDF with labeled text fields and checkboxes.", accept: "", accent: "bg-indigo-50 text-indigo-700 border-indigo-200", input: "none" },
    { id: "calendar-pdf", name: "Printable Monthly Calendar", cat: "generators", desc: "Generate a landscape monthly calendar PDF with weeks starting on Monday.", accept: "", accent: "bg-indigo-50 text-indigo-700 border-indigo-200", input: "none" },
    { id: "address-labels-pdf", name: "Printable Address Label Sheet", cat: "generators", desc: "Create a Letter-size sheet of address labels with cut lines for plain paper.", accept: "", accent: "bg-indigo-50 text-indigo-700 border-indigo-200", input: "none" },
    { id: "highlight-pdf-text", name: "Highlight Matching PDF Text", cat: "organize", desc: "Highlight selectable text runs containing a phrase. Text remains selectable.", accept: ".pdf", accent: "bg-indigo-50 text-indigo-700 border-indigo-200" },
    { id: "pdf-to-docx-text", name: "PDF Text to Word", cat: "convert-from", desc: "Export selectable PDF text to editable DOCX, with a page heading for each source page.", accept: ".pdf", accent: "bg-indigo-50 text-indigo-700 border-indigo-200" },
    { id: "docx-to-pdf-text", name: "Word Text to PDF", cat: "convert-to", desc: "Create a plain PDF from DOCX body text using the built-in Latin font.", accept: ".docx", accent: "bg-indigo-50 text-indigo-700 border-indigo-200", input: "docx" },
    { id: "pdf-to-epub", name: "PDF Text to EPUB", cat: "convert-from", desc: "Turn selectable PDF text into a reflowable EPUB with page chapters and a contents menu.", accept: ".pdf", accent: "bg-indigo-50 text-indigo-700 border-indigo-200" },
    { id: "export-pdf-comments", name: "Export PDF Review Comments", cat: "convert-from", desc: "Download comment text, author, page number, and annotation type as JSON.", accept: ".pdf", accent: "bg-indigo-50 text-indigo-700 border-indigo-200" },
    { id: "add-pdf-note", name: "Add a PDF Sticky Note", cat: "organize", desc: "Place a clickable review note on a selected PDF page.", accept: ".pdf", accent: "bg-indigo-50 text-indigo-700 border-indigo-200" },
    { id: "add-pdf-contents", name: "Insert a Clickable Contents Page", cat: "organize", desc: "Add contents pages with links to the original PDF pages.", accept: ".pdf", accent: "bg-indigo-50 text-indigo-700 border-indigo-200" },
    { id: "set-pdf-language", name: "Set PDF Document Language", cat: "organize", desc: "Set the PDF catalog language tag used by compatible assistive technology.", accept: ".pdf", accent: "bg-indigo-50 text-indigo-700 border-indigo-200" },
    { id: "pdf-accessibility-signals", name: "Inspect PDF Accessibility Signals", cat: "security", desc: "Report document language, title, tags, page structure, and selectable text.", accept: ".pdf", accent: "bg-indigo-50 text-indigo-700 border-indigo-200" },
    { id: "mirror-pdf-pages", name: "Mirror PDF Pages Horizontally", cat: "organize", desc: "Flip each visible page left to right and save the result as an image-based PDF.", accept: ".pdf", accent: "bg-indigo-50 text-indigo-700 border-indigo-200" },
    { id: "extract-pdf-images", name: "Extract Embedded PDF Images", cat: "convert-from", desc: "Export supported raster images embedded in a PDF as PNG files in a ZIP.", accept: ".pdf", accent: "bg-indigo-50 text-indigo-700 border-indigo-200" },
    { id: "searchable-pdf-ocr", name: "Make Scanned PDF Searchable", cat: "optimize", desc: "Add an invisible English OCR text layer to an image-based copy of up to 10 pages.", accept: ".pdf", accent: "bg-indigo-50 text-indigo-700 border-indigo-200" },
    { id: "remove-pdf-review-markup", name: "Remove PDF Review Markup", cat: "security", desc: "Remove ordinary review annotations from pages while keeping links and form widgets.", accept: ".pdf", accent: "bg-indigo-50 text-indigo-700 border-indigo-200" },
    { id: "pdf-print-trim-marks", name: "Add PDF Print Trim Marks", cat: "organize", desc: "Build an image-based print copy with visible crop marks and PDF trim boxes.", accept: ".pdf", accent: "bg-indigo-50 text-indigo-700 border-indigo-200" },
    { id: "redact-pdf-rectangle", name: "Redact a PDF Rectangle", cat: "security", desc: "Black out a rectangular area measured from the displayed page’s top-left. Rebuild all pages as images.", accept: ".pdf", accent: "bg-indigo-50 text-indigo-700 border-indigo-200" },
  ];

  // Application Global State
  const state = {
    activeToolId: "merge-pdf",
    uploadedFiles: [],
    uploadedPdfBytes: null,
    outputBytes: null,
    outputBlob: null,
    outputFilename: "output.pdf",
    previewDoc: null,
    previewPageNum: 1,
    previewTotalPages: 0,
    currentRenderTask: null,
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

  async function createSampleMultiPagePdf(title = "PDFFun Studio Pro Sample Document", withForm = false) {
    const { PDFDocument, StandardFonts } = window.PDFLib;
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const paragraphs = [
      "This is a sample document for testing PDF tools. The first page includes enough selectable text to illustrate how the document preview, text extraction and downloadable reports work in the browser.",
      "The second page demonstrates page management. Try reversing the pages, selecting a range, applying page numbers or exporting each page as an image without uploading this document.",
      "The third page can be used to check page deletion and rotation. Each page is labeled so its position is easy to verify after applying a tool."
    ];
    for (const [index, paragraph] of paragraphs.entries()) {
      const page = doc.addPage([480, 620]);
      page.drawText(sanitizeWinAnsi(title), { x: 35, y: 568, size: 17, font });
      page.drawText(`Sample page ${index + 1}`, { x: 35, y: 530, size: 13, font });
      page.drawText(wrapText(paragraph, 67).join("\n"), { x: 35, y: 480, size: 11, lineHeight: 17, font });
    }
    if (withForm) {
      const field = doc.getForm().createTextField("sample-note");
      field.setText("Example form value");
      field.addToPage(doc.getPage(0), { x: 35, y: 350, width: 185, height: 30 });
    }
    return doc.save({ useObjectStreams: false });
  }

  function openPdf(pdfBytes) {
    if (!window.pdfjsLib) throw Error("The PDF renderer could not load. Reload the page.");
    const vendor = new URL("/vendor/pdfjs/", location.origin);
    return window.pdfjsLib.getDocument({
      data: cloneBytes(pdfBytes),
      cMapUrl: new URL("cmaps/", vendor).href,
      standardFontDataUrl: new URL("standard_fonts/", vendor).href,
      wasmUrl: new URL("wasm/", vendor).href,
      iccUrl: new URL("iccs/", vendor).href,
      isEvalSupported: false,
      enableXfa: false,
    });
  }

  async function withPdf(pdfBytes, run) {
    const task = openPdf(pdfBytes);
    try {
      return await run(await task.promise);
    } finally {
      await task.destroy();
    }
  }

  async function extractPagesTextFromBytes(pdfBytes, limit = Infinity) {
    return withPdf(pdfBytes, async (pdf) => {
      const pages = [];
      for (let pageNum = 1; pageNum <= Math.min(pdf.numPages, limit); pageNum++) {
        const page = await pdf.getPage(pageNum);
        const content = await page.getTextContent();
        const text = content.items.map(item => item.str || "").join(" ").replace(/\s+/g, " ").trim();
        pages.push({ pageNum, text });
      }
      return pages;
    });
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
    openPdf,
    withPdf
  };

})(window, document);
