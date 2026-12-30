import { expect, test, type Page } from "@playwright/test";
import { TrialFixtureWorld } from "./fixtures";

async function signIn(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("Winter2026");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/list/);
}

test("an Amazon gift has no price field, shows a placeholder, and keeps the budget tier the owner picked", async ({ page }) => {
  const world = new TrialFixtureWorld();
  world.seedUser("ada@example.com", "Winter2026", "Ada");
  await world.attach(page);
  await signIn(page, "ada@example.com");
  await expect(page).toHaveURL(/\/list\?id=/);

  await page.getByRole("button", { name: "Add gift" }).click();
  await page.getByLabel("Product link").fill("https://www.amazon.com/dp/B0TEST1234");
  await page.getByLabel("Product link").blur();
  await page.getByRole("button", { name: "More details" }).click();
  await expect(page.getByLabel("Title").first()).toHaveValue("Oak mug");
  await expect(page.getByLabel("Price")).toHaveCount(0);
  await page.getByLabel("Budget tier").selectOption("MID");
  await page.getByRole("button", { name: "Add gift" }).click();

  await expect(page.getByText("See price on Amazon · budget from $25 to $75")).toBeVisible();
  await expect(page.getByTestId("gift-placeholder")).toBeVisible();
  await expect(page.locator("img")).toHaveCount(0);

  await page.getByRole("button", { name: "Edit gift" }).click();
  await expect(page.getByLabel("Edit price")).toHaveCount(0);
  await page.getByLabel("Budget tier").selectOption("OVER_75");
  await page.getByRole("button", { name: "Save gift" }).click();
  await expect(page.getByText("See price on Amazon · budget over $75")).toBeVisible();
});

test("legacy Amazon gifts hide their copied image and price from owner, shopper and guest", async ({ page }) => {
  const world = new TrialFixtureWorld();
  const ada = world.seedUser("ada@example.com", "Winter2026", "Ada");
  const sam = world.seedUser("sam@example.com", "Winter2026", "Sam");
  world.makeFriends(ada.sub, sam.sub);
  const adaList = world.lists.find((list) => list.ownerId === ada.sub && !list.isChild)!;
  world.gifts[adaList.id] = [
    {
      id: "legacy-amazon",
      kind: "PRODUCT",
      title: "Electric kettle",
      url: "https://www.amazon.com/dp/B0KETTLE",
      imageUrl: "https://nicelist.co/gifts/old-kettle",
      image: "https://m.media-amazon.com/images/I/kettle.jpg",
      price: 3517,
      quantity: 1,
      createdAt: "2026-11-01T00:00:00.000Z",
    },
    {
      id: "oak",
      kind: "PRODUCT",
      title: "Oak mug",
      url: "https://shop.example/oak-mug",
      imageUrl: "https://images.example/mug.jpg",
      price: 1842,
      priceSource: "PAGE",
      quantity: 1,
      createdAt: "2026-11-02T00:00:00.000Z",
    },
  ];
  world.claims[adaList.id] = [
    { giftId: "legacy-amazon", slot: 1, sk: "legacy-amazon#0001", status: "OPEN", claimId: "claim-a" },
    { giftId: "oak", slot: 1, sk: "oak#0001", status: "OPEN", claimId: "claim-b" },
  ];
  await world.attach(page);

  const expectCompliant = async () => {
    await expect(page.getByText("Electric kettle")).toBeVisible();
    await expect(page.getByTestId("gift-placeholder")).toHaveCount(1);
    await expect(page.locator('img[src*="amazon"]')).toHaveCount(0);
    await expect(page.getByText("$35.17")).toHaveCount(0);
    await expect(page.getByText("See price on Amazon")).toBeVisible();
    await expect(page.getByRole("img", { name: "Oak mug" })).toBeVisible();
    await expect(page.getByText("$18.42")).toBeVisible();
  };

  await signIn(page, "ada@example.com");
  await page.goto(`/list?id=${adaList.id}`);
  await expectCompliant();
  await page.getByRole("button", { name: "Sign out" }).click();

  await signIn(page, "sam@example.com");
  await page.goto(`/list?t=${adaList.shareToken}`);
  await expectCompliant();
  await page.getByRole("button", { name: "Sign out" }).click();

  await page.goto(`/list?t=${adaList.shareToken}`);
  await expectCompliant();
});
