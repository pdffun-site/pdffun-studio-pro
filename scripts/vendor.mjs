import { PDFDocument, StandardFonts, rgb, degrees, PDFName, PDFArray, PDFDict, PDFRef, PDFHexString, PDFString, PDFNumber, setTextRenderingMode, TextRenderingMode } from "pdf-lib";
import JSZip from "jszip";
import JsBarcode from "jsbarcode";
import QRCode from "qrcode";

Object.assign(window, {
  PDFLib: { PDFDocument, StandardFonts, rgb, degrees, PDFName, PDFArray, PDFDict, PDFRef, PDFHexString, PDFString, PDFNumber, setTextRenderingMode, TextRenderingMode },
  JSZip,
  JsBarcode,
  QRCode,
});
