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

test("tool catalog coverage matches the 21 enabled languages", async ({ page }) => {
  await page.goto("/");
  const coverage = await page.evaluate(() => {
    const locale = window.PDFFunLocale;
    const tools = window.PDFFun.TOOLS;
    const languages = [...document.querySelector("#pdffunLocale").options].map(option => option.value);
    const controlKeys = ["selectFiles", "run", "sample", "download", "mergeSeparator", "splitPageRange",
      "rotationAngle", "cropMargin", "organizePageOrder"];
    const englishControls = controlKeys.map(key => locale.get(key));
    return languages.filter(code => code !== "en").map(code => {
      locale.change(code);
      return {
        code,
        names: tools.filter(tool => locale.toolName(tool) !== tool.name).length,
        descriptions: tools.filter(tool => locale.toolDescription(tool).lang === code).map(tool => tool.id),
        controls: controlKeys.every((key, index) => locale.get(key)?.trim() && locale.get(key) !== englishControls[index]),
      };
    });
  });

  expect(coverage).toHaveLength(20);
  for (const language of coverage) {
    expect(language.names, language.code).toBe(["es", "fr"].includes(language.code) ? 101 : 38);
    expect(language.descriptions.sort(), language.code).toEqual(["crop-pdf", "merge-pdf", "organize-pdf", "rotate-pdf", "split-pdf"]);
    expect(language.controls, language.code).toBe(true);
  }
});

test("translated descriptions are searchable and split options survive a language change", async ({ page }) => {
  await page.goto("/?tool=split-pdf");
  const range = page.locator("#optSplitRange");
  await range.fill("odd");
  await page.locator("#pdffunLocale").selectOption("ja");
  await expect(range).toHaveAccessibleName("ページ範囲（例：1-2、奇数は odd、偶数は even）");
  await expect(range).toHaveValue("odd");
  await expect(page.locator("#activeToolDesc")).toHaveAttribute("lang", "ja");
  await expect(page.locator("#activeToolDesc")).toContainText("新しい PDF に保存します");
  await expect(page.locator('[data-tool-id="page-numbers"] p')).toHaveAttribute("lang", "en");
  await page.locator("#closeWorkspace").click();
  await page.locator("#searchInput").fill("同じページを繰り返す");
  const card = page.locator(".tool-card");
  await expect(card).toHaveCount(1);
  await expect(card).toHaveAttribute("data-tool-id", "organize-pdf");
  await expect(card.getByRole("heading")).toHaveText("PDF のページを並べ替え");
  await page.goto("/?tool=merge-pdf");
  await expect(page.locator("#optMergeSep")).toHaveAccessibleName("ファイルの間にタイトル付きの区切りページを挿入");
});

test("rotate, crop, and page order controls use the selected language", async ({ page }) => {
  await page.goto("/?tool=crop-pdf");
  const locale = page.locator("#pdffunLocale");
  const option = page.locator("#optExtra");
  await option.fill("12");
  await locale.selectOption("ar");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.locator("#activeToolTitle")).toHaveText("قص صفحات PDF");
  await expect(page.locator("#activeToolDesc")).toHaveAttribute("lang", "ar");
  await expect(option).toHaveAccessibleName("مقدار الهامش المراد اقتطاعه (بالنقاط)");
  await expect(option).toHaveValue("12");
  await locale.selectOption("zh-Hans");
  await expect(option).toHaveAccessibleName("裁剪边距（单位：点）");
  await expect(option).toHaveValue("12");
  await page.goto("/?tool=rotate-pdf");
  await expect(option).toHaveAccessibleName("旋转角度（90°、180° 或 270°）");
  await expect(page.locator("#activeToolDesc")).toHaveText("将所有页面永久旋转 90°、180° 或 270°。");
  await page.goto("/?tool=organize-pdf");
  await expect(option).toHaveAccessibleName("页面顺序，用逗号分隔（允许重复选页）");
});
