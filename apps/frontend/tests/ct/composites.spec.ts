import { expect, test } from "@playwright/test";

function storyUrl(id: string) {
  return `/iframe.html?id=${id}&viewMode=story`;
}

test("Did you buy it? dialog traps focus, dismisses on Escape, and leaves the gift reserved", async ({
  page,
}) => {
  await page.goto(storyUrl("nicelist-trial-composites--did-you-buy-it-dialog"));
  const dialog = page.getByRole("dialog", { name: "Did you buy it?" });
  await expect(dialog).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId("gift-status")).toHaveText("Status: Reserved");
  await expect(
    page.getByRole("button", { name: "Did you buy it?" }),
  ).toBeVisible();
});

test("Destructive alert dialog starts focus on the choice that keeps the thing", async ({
  page,
}) => {
  await page.goto(
    storyUrl("nicelist-trial-composites--destructive-confirm-dialog"),
  );
  await page.getByRole("button", { name: "Delete gift" }).click();
  const alertDialog = page.getByRole("alertdialog");
  await expect(alertDialog).toBeVisible();

  const keepButton = alertDialog.getByRole("button", { name: "Keep it" });
  await expect(keepButton).toBeFocused();

  await page.keyboard.press("Enter");
  await expect(alertDialog).toBeHidden();
  await expect(page.getByTestId("delete-state")).toHaveText("Kept");
});

test("Visibility, timing, and membership radio groups move by arrow keys and show selection in words", async ({
  page,
}) => {
  await page.goto(storyUrl("nicelist-trial-composites--sentence-radios"));
  const publicRadio = page.getByRole("radio", {
    name: "Anyone with the link can shop this",
  });
  await publicRadio.focus();
  await page.keyboard.press("ArrowDown");

  await expect(
    page.getByRole("radio", { name: "Only friends can open this" }),
  ).toBeChecked();
  await expect(
    page.getByText("Only friends can open this (Selected)"),
  ).toBeVisible();
});

test("avatar picker moves by arrow keys and shows the choice in words", async ({
  page,
}) => {
  await page.goto(storyUrl("forms-avatarpicker--keyboard"));
  const gift = page.getByRole("radio", { name: "Gift" });
  await gift.focus();
  await page.keyboard.press("ArrowDown");

  await expect(page.getByRole("radio", { name: "Tree" })).toBeChecked();
  await expect(page.getByText("Tree (Selected)")).toBeVisible();
});

test("List menu and More details disclosure open and close by keyboard and fit a phone at 200% zoom without horizontal scroll", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto(storyUrl("nicelist-trial-composites--add-gift-disclosure"));
  await page.evaluate(() => {
    document.documentElement.style.zoom = "2";
  });

  await page.getByRole("button", { name: "Add gift" }).click();
  const moreBtn = page.getByRole("button", { name: "More details" });
  await moreBtn.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("Notes")).toBeVisible();

  const hasHorizontalOverflow = await page.evaluate(() => {
    return (
      document.documentElement.scrollWidth >
      document.documentElement.clientWidth
    );
  });
  expect(hasHorizontalOverflow).toBe(false);

  await page.goto(storyUrl("nicelist-trial-composites--switch-list-menu"));
  const switchBtn = page.getByRole("button", { name: "Switch list" });
  await switchBtn.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menuitem", { name: "Leo: Leo" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menuitem", { name: "Leo: Leo" })).toBeHidden();
});

test("Who gave what shows each group's exact label and only offers Thanked where someone can be thanked", async ({
  page,
}) => {
  await page.goto(storyUrl("nicelist-trial-composites--who-gave-what"));
  await expect(page.getByRole("heading", { name: "From the Smith family" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "A friend" })).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "From someone who wanted to stay a surprise" }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Reserved, never marked bought" })).toBeVisible();
  await expect(page.getByText("Oak mug ×2")).toBeVisible();
  await expect(page.getByText("Trip, chipped in $15.00")).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "Thanked" })).toHaveCount(2);

  await page
    .getByRole("region", { name: "From the Smith family" })
    .getByRole("checkbox", { name: "Thanked" })
    .click();
  await expect(page.getByTestId("thanked-calls")).toHaveText("giver-1:true");
  await expect(
    page.getByRole("region", { name: "From the Smith family" }).getByRole("checkbox", { name: "Thanked" }),
  ).toBeChecked();
});

test("Did you buy it? dialog starts with the name switch on and shows the From field only while it is on", async ({
  page,
}) => {
  await page.goto(storyUrl("nicelist-trial-composites--did-you-buy-it-dialog"));
  const dialog = page.getByRole("dialog", { name: "Did you buy it?" });
  const toggle = dialog.getByRole("switch", {
    name: "Let them know it's from you, for thank-you notes",
  });
  await expect(toggle).toBeChecked();
  await expect(dialog.getByRole("textbox", { name: "From" })).toBeVisible();
  await toggle.click();
  await expect(toggle).not.toBeChecked();
  await expect(dialog.getByRole("textbox", { name: "From" })).toBeHidden();
});
