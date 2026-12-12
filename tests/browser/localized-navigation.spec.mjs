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

for (const language of [
  { code: "it", merge: "Unisci PDF" },
  { code: "id", merge: "Gabungkan PDF" },
  { code: "hi", merge: "PDF जोड़ें" },
  { code: "nl", merge: "PDF samenvoegen" },
  { code: "pl", merge: "Scal PDF" },
  { code: "vi", merge: "Ghép PDF" },
  { code: "ja", merge: "PDF を結合" },
  { code: "ko", merge: "PDF 합치기" },
  { code: "zh-Hans", merge: "合并 PDF" },
  { code: "tr", merge: "PDF birleştir" },
  { code: "ru", merge: "Объединить PDF" },
  { code: "uk", merge: "Об’єднати PDF" },
  { code: "sv", merge: "Slå ihop PDF" },
  { code: "bn", merge: "PDF একত্র করুন" },
]) {
  test(`${language.code} localizes the active tool and survives a reload`, async ({ page }) => {
    await page.goto("/?tool=merge-pdf");
    await page.locator("#pdffunLocale").selectOption(language.code);
    await expect(page.locator("#activeToolTitle")).toHaveText(language.merge);
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("lang", language.code);
    await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
    await expect(page.locator("#activeToolTitle")).toHaveText(language.merge);
  });
}
