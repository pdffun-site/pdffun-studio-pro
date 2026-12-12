import { expect, test } from "@playwright/test";
import { PDFDocument } from "pdf-lib";

test("the Android export adapter receives a real generated PDF", async ({ page }) => {
  await page.addInitScript(() => {
    window.PDFFunAndroid = {
      save(name, mime, base64) {
        window.lastAndroidExport = { name, mime, base64 };
      },
    };
  });
  await page.goto("/?tool=blank-pdf");
  await page.locator("#sampleBtn").click();
  await expect(page.locator("#downloadBtn")).toBeEnabled();
  await page.locator("#downloadBtn").click();
  await expect.poll(() => page.evaluate(() => window.lastAndroidExport?.name)).toMatch(/\.pdf$/);
  const result = await page.evaluate(() => window.lastAndroidExport);
  expect(result.mime).toBe("application/pdf");
  const pdf = await PDFDocument.load(Buffer.from(result.base64, "base64"));
  expect(pdf.getPageCount()).toBe(1);
});
