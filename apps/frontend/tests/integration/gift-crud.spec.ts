import { expect, test } from "@playwright/test";
import { TrialFixtureWorld } from "./fixtures";

test("owner can add, rename, and delete a gift", async ({ page }) => {
  const world = new TrialFixtureWorld();
  world.seedUser("ada@example.com", "Winter2026", "Ada");
  await world.attach(page);

  await page.goto("/login");
  await page.getByLabel("Email").fill("ada@example.com");
  await page.getByLabel("Password").fill("Winter2026");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/list\?id=/);

  await page.getByRole("button", { name: "Add gift" }).click();
  await page.getByRole("button", { name: "Custom gift" }).click();
  await page.getByLabel("Title").fill("Wooden train");
  await page.getByRole("button", { name: "Add gift" }).click();
  await expect(page.getByText("Wooden train")).toBeVisible();

  await page.getByRole("button", { name: "Edit gift" }).click();
  await page.getByLabel("Edit title").fill("Painted train");
  await page.getByRole("button", { name: "Save gift" }).click();
  await expect(page.getByText("Painted train")).toBeVisible();

  await page.getByRole("button", { name: "Delete gift" }).click();
  const dialog = page.getByRole("alertdialog", { name: "Delete this gift?" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Delete gift" }).click();
  await expect(page.getByText("Painted train")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Add gift" })).toBeVisible();
});
