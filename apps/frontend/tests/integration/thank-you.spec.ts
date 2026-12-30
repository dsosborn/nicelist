import { expect, test, type Page } from "@playwright/test";
import { claimSlots } from "../../../../infra/domain/rules.mjs";
import { TrialFixtureWorld } from "./fixtures";

const SWITCH_IN_DIALOG = "Let them know it's from you, for thank-you notes";
const SWITCH_COMPACT = "Name on their thank-you list";
const NAMES = [/\bSam\b/, /\bJo\b/, /\bLee\b/, /\bPat\b/, /Smith/];

type World = ReturnType<typeof buildWorld>;

function buildWorld() {
  const world = new TrialFixtureWorld();
  const ada = world.seedUser("ada@example.com", "Winter2026", "Ada");
  const sam = world.seedUser("sam@example.com", "Winter2026", "Sam");
  const jo = world.seedUser("jo@example.com", "Winter2026", "Jo");
  const lee = world.seedUser("lee@example.com", "Winter2026", "Lee");
  const pat = world.seedUser("pat@example.com", "Winter2026", "Pat");
  for (const friend of [sam, jo, lee, pat]) world.makeFriends(ada.sub, friend.sub);
  const list = world.lists.find((row) => row.ownerId === ada.sub && !row.isChild)!;
  const gifts: Record<string, string> = {};
  for (const [title, quantity] of [["Mug", 2], ["Scarf", 1], ["Book", 1]] as const) {
    const id = world.nextId("gift");
    gifts[title] = id;
    world.gifts[list.id] = (world.gifts[list.id] || []).concat([
      { id, kind: "CUSTOM", title, quantity, createdAt: "2026-11-01T00:00:00.000Z" },
    ]);
    const ids = Array.from({ length: quantity }, () => world.nextId("claim"));
    world.claims[list.id] = (world.claims[list.id] || []).concat(claimSlots(id, quantity, ids));
  }
  return { world, ada, sam, jo, lee, pat, list, gifts };
}

async function signIn(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("Winter2026");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/list/);
}

async function signOut(page: Page) {
  await page.getByRole("button", { name: "Sign out" }).click();
}

async function expectNoNames(page: Page) {
  for (const name of NAMES) await expect(page.locator("body")).not.toContainText(name);
}

async function reveal(page: Page) {
  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByRole("button", { name: "Reveal" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Reveal" }).click();
  await expect(page.getByRole("button", { name: "See who gave what" })).toBeVisible();
}

function seedBoughtWithoutUi(setup: World) {
  const { world, list, gifts, sam, jo, lee, pat } = setup;
  const claimFor = (giftId: string, slot: number) =>
    world.claims[list.id].find((row) => row.giftId === giftId && row.slot === slot)!;
  const mug1 = claimFor(gifts.Mug, 1);
  Object.assign(mug1, { status: "PURCHASED", shopperId: sam.sub, shopperName: "Sam", fromLabel: "the Smith family", credit: true });
  const mug2 = claimFor(gifts.Mug, 2);
  Object.assign(mug2, { status: "PURCHASED", shopperId: jo.sub, shopperName: "Jo", credit: false });
  Object.assign(claimFor(gifts.Scarf, 1), { status: "RESERVED", shopperId: lee.sub, shopperName: "Lee" });
  Object.assign(claimFor(gifts.Book, 1), { status: "PURCHASED", shopperId: pat.sub, shopperName: "Pat", fromLabel: "Pat's crew" });
  list.revealedAt = "2026-12-26T00:00:00.000Z";
}

async function openThanks(page: Page) {
  await page.getByRole("button", { name: "See who gave what" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Show names" }).click();
  await expect(page.getByRole("heading", { name: "Who gave what" })).toBeVisible();
}

test("buyers opt in or out, change their mind after reveal, and the owner sees names only after confirming", async ({
  page,
}) => {
  const setup = buildWorld();
  const { world, ada, list, gifts } = setup;
  await world.attach(page);
  const share = `/list?t=${list.shareToken}`;
  const card = (title: string) => page.locator(`#gift-${gifts[title]}`);

  // 1. Sam buys a mug with the switch on by default and a family label.
  await signIn(page, "sam@example.com");
  await page.goto(share);
  await card("Mug").getByRole("button", { name: "I'll get this" }).click();
  let dialog = page.getByRole("dialog", { name: "Did you buy it?" });
  const dialogSwitch = dialog.getByRole("switch", { name: SWITCH_IN_DIALOG });
  await expect(dialogSwitch).toBeChecked();
  await dialog.getByLabel("From", { exact: true }).fill("the Smith family");
  await dialog.getByRole("button", { name: "Yes" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("switch", { name: SWITCH_COMPACT })).toBeChecked();
  await signOut(page);

  // 2. Jo buys the second mug with the switch off.
  await signIn(page, "jo@example.com");
  await page.goto(share);
  await card("Mug").getByRole("button", { name: "I'll get this" }).click();
  dialog = page.getByRole("dialog", { name: "Did you buy it?" });
  await dialog.getByRole("switch", { name: SWITCH_IN_DIALOG }).click();
  await expect(dialog.getByLabel("From", { exact: true })).toBeHidden();
  await dialog.getByRole("button", { name: "Yes" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("switch", { name: SWITCH_COMPACT })).not.toBeChecked();
  await signOut(page);

  // 3. Lee reserves the scarf and never marks it bought.
  await signIn(page, "lee@example.com");
  await page.goto(share);
  await card("Scarf").getByRole("button", { name: "I'll get this" }).click();
  await page.getByRole("dialog", { name: "Did you buy it?" }).getByRole("button", { name: "Not yet" }).click();
  await expect(page.getByText("Taken by Lee")).toBeVisible();
  await signOut(page);

  // 4. Pat buys the book and later stops being Ada's friend.
  await signIn(page, "pat@example.com");
  await page.goto(share);
  await card("Book").getByRole("button", { name: "I'll get this" }).click();
  await page.getByRole("dialog", { name: "Did you buy it?" }).getByRole("button", { name: "Yes" }).click();
  await expect(page.getByRole("switch", { name: SWITCH_COMPACT })).toBeChecked();
  await signOut(page);
  world.unfriend(ada.sub, setup.pat.sub);

  // 5. Ada reveals and the page names nobody.
  await signIn(page, "ada@example.com");
  await reveal(page);
  await expect(page.getByText("3 of 4 were purchased")).toBeVisible();
  await page.getByRole("button", { name: "See which gifts were purchased" }).click();
  const scarf = page.getByRole("listitem").filter({ hasText: "Scarf" });
  await expect(scarf.getByText("Reserved, never marked bought")).toBeVisible();
  await expect(scarf.getByText("Still open")).toHaveCount(0);
  await expectNoNames(page);
  await signOut(page);

  // 6. Sam changes his mind after reveal and it sticks.
  await signIn(page, "sam@example.com");
  await page.goto(share);
  const samSwitch = page.getByRole("switch", { name: SWITCH_COMPACT });
  await expect(samSwitch).toBeEnabled();
  await samSwitch.click();
  await expect
    .poll(() => world.claims[list.id].find((row) => row.shopperId === setup.sam.sub)?.credit)
    .toBe(false);
  await expect(samSwitch).toBeEnabled();
  await samSwitch.click();
  await expect(samSwitch).toBeEnabled();
  await page.getByLabel("From (for thank-you notes)").fill("the Smith family");
  await page.getByRole("button", { name: "Save name" }).click();
  await expect
    .poll(() => world.claims[list.id].find((row) => row.shopperId === setup.sam.sub)?.fromLabel)
    .toBe("the Smith family");
  await signOut(page);

  // 7. Ada declines once, then confirms and sees the four groups.
  await signIn(page, "ada@example.com");
  await expect(page.getByRole("heading", { name: "Who gave what" })).toBeHidden();
  await page.getByRole("button", { name: "See who gave what" }).click();
  const confirm = page.getByRole("alertdialog", { name: "See who gave what?" });
  await expect(confirm).toContainText(
    "This shows givers' names, for thank-you notes. After you open it, givers can't switch their name off.",
  );
  await confirm.getByRole("button", { name: "Not now" }).click();
  await expectNoNames(page);
  expect(list.thanksOpenedAt).toBeUndefined();
  await page.getByRole("button", { name: "See who gave what" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Show names" }).click();
  await expect(page.getByRole("heading", { name: "Who gave what" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "From the Smith family" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "A friend", exact: true })).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "From someone who wanted to stay a surprise" }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Reserved, never marked bought" })).toBeVisible();
  for (const name of [/\bJo\b/, /\bLee\b/, /\bPat\b/]) {
    await expect(page.locator("body")).not.toContainText(name);
  }
  await expect(page.getByRole("checkbox", { name: "Thanked" })).toHaveCount(2);

  // 8. The Thanked mark survives a reload, and reload does not open the list by itself.
  const smith = page.getByRole("region", { name: "From the Smith family" });
  await smith.getByRole("checkbox", { name: "Thanked" }).click();
  await expect.poll(() => list.thankedGroups).toEqual(["giver-1"]);
  await page.reload();
  await expect(page.getByRole("button", { name: "See who gave what" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Who gave what" })).toBeHidden();
  await expectNoNames(page);
  await page.getByRole("button", { name: "See who gave what" }).click();
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  await expect(
    page.getByRole("region", { name: "From the Smith family" }).getByRole("checkbox", { name: "Thanked" }),
  ).toBeChecked();
  await signOut(page);

  // 9. Sam now sees the control locked, and the server refuses a direct change.
  await signIn(page, "sam@example.com");
  await page.goto(share);
  await expect(page.getByRole("switch", { name: SWITCH_COMPACT })).toBeDisabled();
  await expect(page.getByText("They've opened their thank-you list.")).toBeVisible();
  const slot = world.claims[list.id].find((row) => row.shopperId === setup.sam.sub)!;
  const message = await page.evaluate(
    async ({ listId, giftId, slotNumber }) => {
      const key = Object.keys(localStorage).find((item) => item.endsWith(".idToken"))!;
      const response = await fetch("https://fixture.appsync-api.us-east-1.amazonaws.com/graphql", {
        method: "POST",
        headers: { authorization: localStorage.getItem(key)!, "content-type": "application/json" },
        body: JSON.stringify({
          query: `mutation ($listId: ID!, $giftId: ID!, $slot: Int!) { setGiftCredit(listId: $listId, giftId: $giftId, slot: $slot, credit: false) { id } }`,
          variables: { listId, giftId, slot: slotNumber },
        }),
      });
      const body = await response.json();
      return body.errors?.[0]?.message as string | undefined;
    },
    { listId: list.id, giftId: slot.giftId as string, slotNumber: slot.slot as number },
  );
  expect(message).toBe("The thank-you list is already open.");
  expect(slot.fromLabel).toBe("the Smith family");
});

test("a deleted account shows as a friend on the thank-you list", async ({ page }) => {
  const setup = buildWorld();
  const { world, pat } = setup;
  seedBoughtWithoutUi(setup);
  world.deleteProfile(pat.sub);
  await world.attach(page);
  await signIn(page, "ada@example.com");
  await openThanks(page);
  await expect(page.getByRole("heading", { name: "From the Smith family" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "A friend", exact: true })).toBeVisible();
  await expect(page.locator("body")).not.toContainText(/\bPat\b/);
  await expect(page.locator("body")).not.toContainText("Pat's crew");
});

test("the child's own view never shows names or the thank-you list", async ({ page }) => {
  const setup = buildWorld();
  const { world, ada, sam } = setup;
  const child = {
    id: world.nextId("list"),
    ownerId: ada.sub,
    recipientId: world.nextId("child"),
    recipientName: "Leo",
    isChild: true,
    name: "Leo",
    visibility: "PUBLIC",
    shareToken: world.nextId("tok"),
    createdAt: "2026-11-01T00:00:00.000Z",
    managerIds: [ada.sub, sam.sub],
    revealedAt: "2026-12-26T00:00:00.000Z",
  };
  world.lists.push(child);
  const giftId = world.nextId("gift");
  world.gifts[child.id] = [
    { id: giftId, kind: "CUSTOM", title: "Train set", quantity: 1, createdAt: "2026-11-01T00:00:00.000Z" },
  ];
  world.claims[child.id] = claimSlots(giftId, 1, [world.nextId("claim")]).map((row: Record<string, unknown>) => ({
    ...row,
    status: "PURCHASED",
    shopperId: sam.sub,
    shopperName: "Sam",
  }));
  await world.attach(page);
  await signIn(page, "ada@example.com");
  await page.goto(`/list?id=${child.id}`);

  await expect(page.getByText("1 of 1 were purchased")).toBeVisible();
  await expect(page.getByText("Bought by Sam")).toBeVisible();
  await expect(page.getByRole("button", { name: "See who gave what" })).toBeVisible();

  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByRole("button", { name: "Show the view a child would see" }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "See who gave what" })).toBeHidden();
  await expect(page.locator("body")).not.toContainText(/\bSam\b/);
  await expect(page.locator("body")).not.toContainText("Bought by");
});
