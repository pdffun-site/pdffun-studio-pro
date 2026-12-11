(()=>{const paths={
'merge-pdf':'M4 3h10v14H4z M10 7h10v14H10 M7 8h4 M7 11h4', 'split-pdf':'M5 3h14v18H5z M12 3v3m0 3v2m0 3v2m0 3v2','compress-pdf':'M3 8h5V3m13 5h-5V3M3 16h5v5m13-5h-5v5 M3 3l5 5m13-5-5 5M3 21l5-5m13 5-5-5','pdf-to-jpg':'M3 4h18v16H3z M3 17l6-6 4 4 3-3 5 5 M16 8h.01','pdf-to-png':'M3 4h18v16H3z M3 17l6-6 4 4 3-3 5 5 M16 8h.01','rotate-pdf':'M20 10a8 8 0 1 0-2 8 M20 4v6h-6','crop-pdf':'M6 2v16h16 M2 6h16v16','page-numbers':'M8 3L6 21M18 3l-2 18M3 9h18M2 15h18','barcode-generator':'M3 4v16M6 4v16M10 4v16M12 4v16M16 4v16M20 4v16','ai-summarizer':'M12 2l2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5z','ocr-pdf':'M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5M7 9h10M7 13h10M7 17h6','edit-pdf':'M4 3h11v18H4z M10 16l2-5 7-7 3 3-7 7z','visual-page-deleter':'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7','metadata-scrubber':'M12 2l9 4v6c0 5-5 8-9 10-4-2-9-5-9-10V6z M8 12l3 3 5-6',...{"add-header-footer": "M4 3h16v18H4z M7 6h10 M7 18h10 M8 10h8m-8 3h8", "add-watermark": "M4 3h16v18H4z M7 9l2 7 3-5 3 5 2-7", "bates-numbering": "M3 5h18v14H3z M7 9v6m4-6h3v6h-3z M17 9v6", "compress-target": "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10z M12 12h.01", "flatten-pdf": "M3 7l9-4 9 4-9 4z M3 12l9 4 9-4 M3 17l9 4 9-4", "invoice-generator": "M5 3h14v18l-3-2-4 2-4-2-3 2z M8 7h8 M8 11h8 M8 15h4", "jpg-to-pdf": "M2 4h10v12H2z M3 13l3-4 5 5 M14 8h7v13H11v-3 M14 15h4", "organize-pdf": "M3 3h7v8H3z M14 3h7v8h-7z M3 15h7v6H3z M14 15h7v6h-7z", "pdf-to-markdown": "M3 4h18v16H3z M6 15V9l3 3 3-3v6 M16 9v6m-2-2 2 2 2-2", "pdf-to-powerpoint": "M3 4h18v13H3z M12 17v4m-4 0h8 M7 13V8h4v3H7", "pdf-to-text": "M5 3h14v18H5z M8 7h8 M8 11h8 M8 15h5", "resize-pdf": "M5 5h14v14H5z M2 2h5M2 2v5 M22 22h-5m5 0v-5 M2 2l5 5m15 15-5-5", "pdf-to-png": "M3 4h18v16H3z M3 17l6-6 4 4 3-3 5 5 M15 7h3v3h-3z"},
  "reverse-pdf": "M6 4h12m-12 8h12m-12 8h12 M3 8V4l-2 2m20 10v4l2-2",
  "interleave-pdfs": "M3 6h4l10 12h4m-4-4 4 4-4 4M3 18h4l10-12h4m-4-4 4 4-4 4",
  "split-pages-zip": "M5 3h10l4 4v14H5z M12 3v3m0 2v2m0 2v2m0 2v3m3-16v4h4",
  "insert-blank-pages": "M3 4h8v16H3z M14 5h7v14h-7z m0 7h7m-3.5-3.5v7",
  "duplicate-pages": "M8 7h12v14H8z M4 17V3h12 M11 14h6m-3-3v6",
  "two-up-pdf": "M2 5h20v14H2z M6 8h5v8H6z M13 8h5v8h-5z",
  "blank-pdf": "M5 3h10l4 4v14H5z M15 3v5h4",
  "text-to-pdf": "M3 4h8m-4 0v12m-3 0h6m3-5h8v10h-8z m2 4h4m-4 3h4",
  "combine-text-files": "M3 4h7m-7 4h5m6-4h7m-5 4h5M6 11l6 5 6-5m-6 5v5m-4 0h8",
  "normalize-text": "M3 5h18M3 10h13M3 15h18M3 20h9m5-2 2 2 3-4",
  "pdf-to-json": "M9 4H7a2 2 0 0 0-2 2v3l-2 3 2 3v3a2 2 0 0 0 2 2h2m6-16h2a2 2 0 0 1 2 2v3l2 3-2 3v3a2 2 0 0 1-2 2h-2M10 12h.01m4 0h.01",
  "pdf-to-html": "M3 5h18v14H3z M3 8h18m-12 3-3 3 3 3m6-6 3 3-3 3",
  "pdf-to-webp": "M3 4h18v16H3z M6 16l4-5 4 5m1-8h3m-1.5-1.5v3",
  "pdf-grayscale": "M3 5h18v14H3z M7 8v8m3-8v8m4-8v8m3-8v8",
  "pdf-invert-colors": "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z m0 0v18m-5-7h2m6-4h2",
  "rasterize-pdf": "M4 4h16v16H4z M4 10h16m-16 5h16M9 4v16m6-16v16",
  "pdf-page-report": "M4 5h16v14H4z m3 3v3m3-3v2m3-2v3m3-3v2",
  "pdf-metadata-report": "M5 3h10l4 4v14H5z m10 0v5h4M12 11h.01m0 3v4",
  "pdf-link-report": "M10 13a4 4 0 0 0 6 1l4-4a4 4 0 0 0-6-6l-2 2m2 5a4 4 0 0 0-6-1l-4 4a4 4 0 0 0 6 6l2-2",
  "pdf-form-report": "M4 3h16v18H4z m3 5 1 1 2-2m3 1h4M7 13h3v3H7z m6 1h4",
  "pdf-safety-report": "M12 2l8 4v6c0 4-4 8-8 10-4-2-8-6-8-10V6z m0 6v5m0 3h.01",
  "file-checksum": "M8 3 6 21M18 3l-2 18M3 9h18M2 15h18m8-3h4",
  "compare-pdf-text": "M3 4h7v16H3z M14 4h7v16h-7z M5 8h3m8 0h3M5 12h2m9 3h3",
  "pdf-text-statistics": "M4 20h16M7 17v-5m5 5V5m5 12V8",
};
  window.hybridIcon = id => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[id] || 'M5 3h10l4 4v14H5z M15 3v5h4 M8 12h8m-8 4h6'}"/></svg>`;

  document.addEventListener("DOMContentLoaded", () => {
    document.querySelectorAll("[data-symbol]").forEach(el => { el.innerHTML = window.hybridIcon(el.dataset.symbol); });
  });
})();
