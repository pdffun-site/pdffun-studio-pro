import { expect, test } from "@playwright/test";
import { PDFDocument, rgb } from "pdf-lib";

test("mirroring moves a left-aligned colored block to the right", async ({ page }) => {
  const doc = await PDFDocument.create();
  doc.addPage([200, 100]).drawRectangle({ x: 12, y: 15, width: 40, height: 70, color: rgb(0.85, 0.1, 0.13) });
  await page.goto("/?tool=mirror-pdf-pages");
  await page.locator("#primaryFileInput").setInputFiles({
    name: "asymmetric.pdf", mimeType: "application/pdf", buffer: Buffer.from(await doc.save()),
  });
  await expect(page.locator("#toolStatusText")).toContainText("selected");
  await page.locator("#processBtn").click();
  await expect(page.locator("#toolStatusText")).toHaveText(/^Ready:/);
  await expect(page.locator("#downloadBtn")).toBeEnabled();
  const pixels = await page.evaluate(() => window.PDFFun.withPdf(window.PDFFun.state.outputBytes, async pdf => {
    const first = await pdf.getPage(1);
    const viewport = first.getViewport({ scale: 1 });
    const canvas = document.createElement("canvas");
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    await first.render({ canvas, viewport }).promise;
    const context = canvas.getContext("2d");
    return [32, 168].map(x => Array.from(context.getImageData(x, 50, 1, 1).data));
  }));
  expect(pixels[0]).toEqual([255, 255, 255, 255]);
  expect(pixels[1][0]).toBeGreaterThan(170);
  expect(pixels[1][1]).toBeLessThan(50);
});
