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

const notFound = (page: Page) => page.getByRole("heading", { name: "This list wasn't found." });

test("a deleted list's old URL shows not-found and links to a remaining list", async ({ page }) => {
  const world = new TrialFixtureWorld();
  const ada = world.seedUser("ada@example.com", "Winter2026", "Ada");
  const tempId = world.seedWishlist(ada.sub, "Temporary list", ["Kite"]);
  await world.attach(page);
  await signIn(page, "ada@example.com", "Winter2026");

  await page.goto(`/list?id=${tempId}`);
  await expect(page.getByRole("heading", { name: "Temporary list" })).toBeVisible();
  await deleteOpenList(page);
  await expect(page.getByRole("heading", { name: "Temporary list" })).toHaveCount(0);

  await page.goto(`/list?id=${tempId}`);
  await expect(notFound(page)).toBeVisible();
  await expect(page.getByText("It may have been deleted, or it isn't one you manage.")).toBeVisible();
  await expect(page.getByText("Loading…")).toHaveCount(0);
  await expect(page.getByRole("link", { name: /Ada's list/ })).toBeVisible();

  await page.getByRole("link", { name: "Open my lists" }).click();
  await expect(page).toHaveURL(/\/list\?id=/);
  await expect(page).not.toHaveURL(new RegExp(`id=${tempId}$`));
  await expect(page.getByRole("heading", { name: "Ada's list" })).toBeVisible();
});

test("a deleted only list shows not-found with the New list button", async ({ page }) => {
  const world = new TrialFixtureWorld();
  const ada = world.seedUser("ada@example.com", "Winter2026", "Ada");
  await world.attach(page);
  await signIn(page, "ada@example.com", "Winter2026");

  const onlyId = new URL(page.url()).searchParams.get("id")!;
  expect(world.lists.some((l) => l.id === onlyId && l.ownerId === ada.sub)).toBe(true);
  await deleteOpenList(page);

  await page.goto(`/list?id=${onlyId}`);
  await expect(notFound(page)).toBeVisible();
  await expect(page.getByText("Loading…")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "New list" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Open my lists" })).toHaveCount(0);
});

test("another user's list id shows the same not-found state", async ({ page }) => {
  const world = new TrialFixtureWorld();
  const ada = world.seedUser("ada@example.com", "Winter2026", "Ada");
  world.seedUser("bo@example.com", "Winter2026", "Bo");
  const adaListId = world.seedWishlist(ada.sub, "Ada private", ["Secret"]);
  await world.attach(page);
  await signIn(page, "bo@example.com", "Winter2026");

  await page.goto(`/list?id=${adaListId}`);
  await expect(notFound(page)).toBeVisible();
  await expect(page.getByText("Loading…")).toHaveCount(0);
  await expect(page.getByText("Ada private")).toHaveCount(0);
});

test("moving from an open list to a missing list does not keep the old list", async ({ page }) => {
  const world = new TrialFixtureWorld();
  world.seedUser("ada@example.com", "Winter2026", "Ada");
  await world.attach(page);
  await signIn(page, "ada@example.com", "Winter2026");
  await expect(page.getByRole("heading", { name: "Ada's list" })).toBeVisible();

  await page.evaluate(() => {
    window.history.pushState({}, "", "/list?id=list-missing");
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  await expect(notFound(page)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Ada's list" })).toHaveCount(0);
});
