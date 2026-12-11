import { expect, test } from "@playwright/test";
import { PDFDocument, rgb } from "pdf-lib";

async function upload(page, files) {
  await page.locator("#primaryFileInput").setInputFiles(files);
  await expect(page.locator("#toolStatusText")).toContainText("selected");
  await page.locator("#processBtn").click();
  await expect(page.locator("#toolStatusText")).toHaveText(/^Ready:/);
}

test("letterhead remains visible in unpainted regions beneath the original", async ({ page }) => {
  await page.goto("/?tool=overlay-pdf-letterhead");
  async function fixture(name, x, color) {
    const doc = await PDFDocument.create();
    doc.addPage([200, 200]).drawRectangle({ x, y: 65, width: 50, height: 65, color });
    return { name, mimeType: "application/pdf", buffer: Buffer.from(await doc.save()) };
  }
  await upload(page, [
    await fixture("document.pdf", 20, rgb(0, 0, 1)),
    await fixture("stationery.pdf", 130, rgb(1, 0, 0)),
  ]);
  const colors = await page.evaluate(() => window.PDFFun.withPdf(window.PDFFun.state.outputBytes, async doc => {
    const item = await doc.getPage(1);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 200;
    await item.render({ canvas, viewport: item.getViewport({ scale: 1 }) }).promise;
    const ctx = canvas.getContext("2d");
    return [45, 155].map(x => Array.from(ctx.getImageData(x, 105, 1, 1).data));
  }));
  expect(colors[0][2]).toBeGreaterThan(240);
  expect(colors[0][0]).toBeLessThan(15);
  expect(colors[1][0]).toBeGreaterThan(240);
  expect(colors[1][1]).toBeLessThan(220);
});

test("long CSV tables repeat headers and retain the final row", async ({ page }) => {
  await page.goto("/?tool=csv-to-pdf");
  const rows = ["Product,Quantity", ...Array.from({ length: 75 }, (_, i) => `Item ${i + 1},${i}`)];
  await upload(page, [{ name: "report.csv", mimeType: "text/csv", buffer: Buffer.from(rows.join("\r\n")) }]);
  const pages = await page.evaluate(() => window.PDFFun.extractPagesTextFromBytes(window.PDFFun.state.outputBytes));
  expect(pages.length).toBeGreaterThan(2);
  for (const item of pages) expect(item.text).toContain("Product Quantity");
  expect(pages.at(-1).text).toContain("Item 75 74");
});
