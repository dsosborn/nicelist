import { expect, test, type Page } from "@playwright/test";
import { TrialFixtureWorld } from "./fixtures";

const NOT_FOUND = "This list wasn't found.";
const UNKNOWN_TOKEN = "00000000-0000-0000-0000-000000000000";

function seedAdaAndSam() {
  const world = new TrialFixtureWorld();
  const ada = world.seedUser("ada@example.com", "Winter2026", "Ada");
  const sam = world.seedUser("sam@example.com", "Winter2026", "Sam");
  world.makeFriends(ada.sub, sam.sub);
  const list = world.lists.find((l) => l.ownerId === ada.sub)!;
  return { world, list };
}

async function signInAsSam(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email").fill("sam@example.com");
  await page.getByLabel("Password").fill("Winter2026");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/list\?id=/);
}

test("signed-out visitor on a deleted list's share link sees not-found, not sign-in", async ({ page }) => {
  const { world, list } = seedAdaAndSam();
  list.visibility = "PUBLIC";
  const token = list.shareToken;
  world.lists.splice(world.lists.indexOf(list), 1);
  await world.attach(page);

  await page.goto(`/list?t=${token}`);
  await expect(page.getByText(NOT_FOUND)).toBeVisible();
  await expect(page).toHaveURL(/\/list\?t=/);
  await expect(page).not.toHaveURL(/\/login/);
});

test("signed-out visitor on an unknown share token sees not-found, not sign-in", async ({ page }) => {
  const { world } = seedAdaAndSam();
  await world.attach(page);

  await page.goto(`/list?t=${UNKNOWN_TOKEN}`);
  await expect(page.getByText(NOT_FOUND)).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/list\\?t=${UNKNOWN_TOKEN}`));
});

test("signed-in visitor sees the same not-found for a deleted list's share link", async ({ page }) => {
  const { world, list } = seedAdaAndSam();
  const token = list.shareToken;
  world.lists.splice(world.lists.indexOf(list), 1);
  await world.attach(page);

  await signInAsSam(page);
  await page.goto(`/list?t=${token}`);
  await expect(page.getByText(NOT_FOUND)).toBeVisible();
  await expect(page).toHaveURL(/\/list\?t=/);
});

for (const visibility of ["FRIENDS", "PRIVATE"] as const) {
  test(`signed-out visitor on a ${visibility.toLowerCase()} share link is still sent to sign-in`, async ({ page }) => {
    const { world, list } = seedAdaAndSam();
    list.visibility = visibility;
    await world.attach(page);

    await page.goto(`/list?t=${list.shareToken}`);
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByText(NOT_FOUND)).toHaveCount(0);
  });
}
