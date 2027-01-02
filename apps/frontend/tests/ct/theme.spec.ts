import { expect, test } from "@playwright/test";

function storyUrl(id: string, scheme: "light" | "dark") {
  return `/iframe.html?id=${id}&viewMode=story&globals=colorScheme:${scheme}`;
}

test("forced dark Storybook theme paints portaled dialogs and the shared focus ring", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto(storyUrl("overlay-dialog--did-you-buy-it", "dark"));
  await expect(page.getByRole("dialog")).toBeVisible();

  const theme = await page.evaluate(() => document.documentElement.dataset.theme);
  expect(theme).toBe("dark");

  const dialogBg = await page.getByRole("dialog").evaluate((node) => getComputedStyle(node).backgroundColor);
  expect(dialogBg).toBe("rgb(42, 30, 24)");

  await page.keyboard.press("Tab");
  const ring = await page.evaluate(() => {
    const active = document.activeElement;
    if (!active) return null;
    const style = getComputedStyle(active);
    return {
      outline: style.outline,
      offset: style.outlineOffset,
      shadow: style.boxShadow,
    };
  });
  expect(ring?.outline).toContain("2px");
  expect(ring?.offset).toBe("2px");
  expect(ring?.shadow).toContain("6px");
});

test("forced-colors mode keeps a visible system focus indicator", async ({ page }) => {
  await page.emulateMedia({ forcedColors: "active" });
  await page.goto(storyUrl("buttons-button--solid", "light"));
  const save = page.getByRole("button", { name: "Save" });
  await expect(save).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(save).toBeFocused();
  const outline = await save.evaluate((node) => getComputedStyle(node).outlineStyle);
  expect(outline).not.toBe("none");
});
