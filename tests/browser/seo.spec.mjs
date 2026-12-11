import { expect, test } from "@playwright/test";

test("a public tool shares its own URL and describes free access", async ({ page }) => {
  await page.goto("/tool-barcode-generator");
  await expect(page).toHaveTitle("Barcode & QR Code PDF Maker Free Online | PDFFun");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://pdffun.link/tool-barcode-generator");
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", await page.title());
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", "https://pdffun.link/icon-512.png");
  const schema = await page.locator('script[type="application/ld+json"]').textContent();
  expect(JSON.parse(schema)["@graph"]).toEqual(expect.arrayContaining([
    expect.objectContaining({ "@type": "WebApplication", isAccessibleForFree: true }),
  ]));
  await expect(page.getByRole("link", { name: "Open Barcode & QR Code PDF Maker" })).toHaveAttribute("href", "/?tool=barcode-generator");
});
