import { expect, test, type Page } from "@playwright/test";
import { TrialFixtureWorld } from "./fixtures";

const NOT_FOUND = "This list wasn't found.";

async function signIn(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("Winter2026");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/list/);
}

function build() {
  const world = new TrialFixtureWorld();
  const ada = world.seedUser("ada@example.com", "Winter2026", "Ada");
  const sam = world.seedUser("sam@example.com", "Winter2026", "Sam");
  world.makeFriends(ada.sub, sam.sub);
  const adaList = world.lists.find((list) => list.ownerId === ada.sub && !list.isChild)!;
  return { world, ada, sam, adaList };
}

function removeList(world: TrialFixtureWorld, id: string) {
  world.lists = world.lists.filter((list) => list.id !== id);
}

test("signed-out visit to a deleted list's link says it wasn't found without redirecting", async ({ page }) => {
  const { world, adaList } = build();
  const share = `/list?t=${adaList.shareToken}`;
  removeList(world, adaList.id);
  await world.attach(page);

  await page.goto(share);
  await expect(page.getByText(NOT_FOUND)).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/list\\?t=${adaList.shareToken}`));
  await expect(page).not.toHaveURL(/\/login/);
});

test("signed-out visit to a made-up token says it wasn't found without redirecting", async ({ page }) => {
  const { world } = build();
  await world.attach(page);

  const token = "3f2b8c1e-5d4a-4f6b-9a7c-0e1d2c3b4a59";
  await page.goto(`/list?t=${token}`);
  await expect(page.getByText(NOT_FOUND)).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/list\\?t=${token}`));
  await expect(page).not.toHaveURL(/\/login/);
});

test("signed-in visit to a deleted list's link shows the same not-found message", async ({ page }) => {
  const { world, adaList } = build();
  const share = `/list?t=${adaList.shareToken}`;
  removeList(world, adaList.id);
  await world.attach(page);

  await signIn(page, "sam@example.com");
  await page.goto(share);
  await expect(page.getByText(NOT_FOUND)).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/list\\?t=${adaList.shareToken}`));
});

for (const visibility of ["FRIENDS", "PRIVATE"]) {
  test(`signed-out visit to a ${visibility.toLowerCase()} list's link still goes to sign-in and returns`, async ({
    page,
  }) => {
    const { world, adaList } = build();
    adaList.visibility = visibility;
    const share = `/list?t=${adaList.shareToken}`;
    await world.attach(page);

    await page.goto(share);
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByText(NOT_FOUND)).toHaveCount(0);

    await page.getByLabel("Email").fill("sam@example.com");
    await page.getByLabel("Password").fill("Winter2026");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(new RegExp(`/list\\?t=${adaList.shareToken}`));
    if (visibility === "PRIVATE") {
      await expect(page.getByText(NOT_FOUND)).toBeVisible();
    } else {
      await expect(page.getByRole("heading", { name: adaList.name })).toBeVisible();
    }
  });
}
