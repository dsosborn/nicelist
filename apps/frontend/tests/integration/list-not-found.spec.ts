import { expect, test, type Page } from "@playwright/test";
import { TrialFixtureWorld } from "./fixtures";

async function signIn(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/list\?id=/);
}

async function deleteOpenList(page: Page) {
  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByRole("button", { name: "Delete list" }).click();
  const dialog = page.getByRole("alertdialog", { name: "Delete this list?" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Delete list" }).click();
}

const notFoundHeading = (page: Page) =>
  page.getByRole("heading", { name: "This list wasn't found." });

test("a deleted list's owner URL shows not-found with a way back", async ({ page }) => {
  const world = new TrialFixtureWorld();
  const ada = world.seedUser("ada@example.com", "Winter2026", "Ada");
  const tempId = world.seedWishlist(ada.sub, "Temp list", []);
  await world.attach(page);
  await signIn(page, "ada@example.com", "Winter2026");

  await page.goto(`/list?id=${tempId}`);
  await expect(page.getByRole("heading", { name: "Temp list" })).toBeVisible();
  await deleteOpenList(page);
  await expect(page).toHaveURL(/\/list\?id=list-/);
  await expect(page).not.toHaveURL(new RegExp(`id=${tempId}$`));

  await page.goto(`/list?id=${tempId}`);
  await expect(notFoundHeading(page)).toBeVisible();
  await expect(page.getByText("It may have been deleted, or it isn't one you manage.")).toBeVisible();
  await expect(page.getByText("Loading…")).toHaveCount(0);
  await expect(page.getByRole("link", { name: /Ada's list/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Temp list/ })).toHaveCount(0);
  await expect(page.locator('[aria-current="page"]')).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp(`id=${tempId}$`));

  await page.getByRole("link", { name: "Open my lists" }).click();
  await expect(page).toHaveURL(/\/list\?id=list-/);
  await expect(page).not.toHaveURL(new RegExp(`id=${tempId}$`));
  await expect(page.getByRole("heading", { name: "Ada's list" })).toBeVisible();
  await expect(notFoundHeading(page)).toHaveCount(0);
});

test("not-found offers a new list when none remain", async ({ page }) => {
  const world = new TrialFixtureWorld();
  const ada = world.seedUser("ada@example.com", "Winter2026", "Ada");
  const tempId = world.seedWishlist(ada.sub, "Temp list", []);
  await world.attach(page);
  await signIn(page, "ada@example.com", "Winter2026");

  await page.goto(`/list?id=${tempId}`);
  await expect(page.getByRole("heading", { name: "Temp list" })).toBeVisible();
  await deleteOpenList(page);
  await expect(page.getByRole("heading", { name: "Ada's list" })).toBeVisible();
  await deleteOpenList(page);
  await expect(page.getByRole("heading", { name: "Start a list" })).toBeVisible();

  await page.goto(`/list?id=${tempId}`);
  await expect(notFoundHeading(page)).toBeVisible();
  await expect(page.getByText("Loading…")).toHaveCount(0);
  await expect(page.getByText("None yet.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Open my lists" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "New list" })).toBeVisible();
});

test("another user's list id shows the same not-found state", async ({ page }) => {
  const world = new TrialFixtureWorld();
  const ada = world.seedUser("ada@example.com", "Winter2026", "Ada");
  world.seedUser("ben@example.com", "Winter2026", "Ben");
  const adaListId = world.seedWishlist(ada.sub, "Ada private", ["Secret gift"]);
  await world.attach(page);
  await signIn(page, "ben@example.com", "Winter2026");

  await page.goto(`/list?id=${adaListId}`);
  await expect(notFoundHeading(page)).toBeVisible();
  await expect(page.getByText("Loading…")).toHaveCount(0);
  await expect(page.getByText("Secret gift")).toHaveCount(0);
  await expect(page.getByText("Ada private")).toHaveCount(0);
  await expect(page.getByRole("link", { name: /Ben's list/ })).toBeVisible();
});

test("an id that never existed shows not-found", async ({ page }) => {
  const world = new TrialFixtureWorld();
  world.seedUser("ada@example.com", "Winter2026", "Ada");
  await world.attach(page);
  await signIn(page, "ada@example.com", "Winter2026");

  await page.goto("/list?id=does-not-exist");
  await expect(notFoundHeading(page)).toBeVisible();
  await expect(page.getByText("Loading…")).toHaveCount(0);
});

test("navigating from a list to a missing id does not keep the old list on screen", async ({
  page,
}) => {
  const world = new TrialFixtureWorld();
  const ada = world.seedUser("ada@example.com", "Winter2026", "Ada");
  const keepId = world.seedWishlist(ada.sub, "Keep list", ["Kept gift"]);
  await world.attach(page);
  await signIn(page, "ada@example.com", "Winter2026");

  await page.goto(`/list?id=${keepId}`);
  await expect(page.getByRole("heading", { name: "Keep list" })).toBeVisible();

  await page.evaluate(() => {
    window.history.pushState({}, "", "/list?id=missing-list");
  });
  await expect(notFoundHeading(page)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Keep list" })).toHaveCount(0);
  await expect(page.getByText("Kept gift")).toHaveCount(0);
});
