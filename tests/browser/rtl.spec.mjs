import { expect, test } from "@playwright/test";

for (const language of [
  { code: "ar", workspace: "مساحة عملي", merge: "دمج ملفات PDF" },
  { code: "ur", workspace: "میری ورک اسپیس", merge: "PDF فائلیں ضم کریں" },
]) {
  test(`${language.code} preserves RTL from the tool library to the mobile workspace`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/?tool=merge-pdf");
    await page.locator("#pdffunLocale").selectOption(language.code);
    await expect(page.locator("html")).toHaveAttribute("lang", language.code);
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.locator("#activeToolTitle")).toHaveText(language.merge);
    await page.goto("/studio");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(language.workspace);
    await page.locator("#pdffunLocale").selectOption("en");
    await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  });
}
