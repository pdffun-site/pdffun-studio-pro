import { expect, test } from "@playwright/test";

test("mobile keyboard navigation skips to a translated workspace", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/studio");
  await page.locator("#pdffunLocale").selectOption("de");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Mein Arbeitsbereich");
  await page.reload();
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Zum Inhalt springen" });
  await expect(skip).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("main")).toBeFocused();
  await expect(page.locator("html")).toHaveAttribute("lang", "de");

  await page.locator("#pdffunLocale").selectOption("pt");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Meu espaço");
  await page.goto("/?tool=merge-pdf");
  await expect(page.locator("#activeToolTitle")).toHaveText("Unir PDFs");
  await expect(page.locator("html")).toHaveAttribute("lang", "pt");
});
