import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  appendAssociate,
  canPoke,
  claimMailUserIds,
  claimQuantityChange,
  deleteWindows,
  guestGiftView,
  ideaContext,
  openListError,
  ownerGiftView,
  ownerSeesClaims,
  pickPoke,
  pickReserve,
  pickShoppingList,
  ratingDelta,
  ratingLine,
  seasonLockError,
  shapeFriends,
  shapeGuestList,
  shapeMyList,
  shapeReceived,
  shapeShopperList,
  shapeShopping,
  shapeShoppingPerson,
  shopperGiftView,
  shoppingListsFor,
  shoppingPersonAllowed,
  validateAvatarId,
  validateGiftInput,
  visiblePokes,
} from "./rules.mjs";

const gift = {
  id: "g1",
  kind: "PRODUCT",
  title: "Sweater",
  url: "https://www.amazon.com/dp/B00TEST",
  price: 4000,
  notes: "navy, size M",
  quantity: 2,
  createdAt: "2026-11-01T00:00:00.000Z",
};

const claims = [
  { giftId: "g1", slot: 1, status: "RESERVED", shopperId: "sam", shopperName: "Sam", shopperNote: "the blue one", claimId: "c1" },
  { giftId: "g1", slot: 2, status: "OPEN", claimId: "c2" },
];

const adultList = {
  id: "list-1",
  name: "Christmas",
  visibility: "PUBLIC",
  ownerId: "ada",
  recipientId: "ada",
  recipientName: "Ada",
  managerIds: ["ada"],
  shareToken: "tok",
  isChild: false,
};

const pokes = [
  { id: "p-sam", listId: "list-1", senderId: "sam", senderName: "Sam", band: "UNDER_25", createdAt: "2026-11-02T00:00:00.000Z" },
  { id: "p-jo", listId: "list-1", senderId: "jo", senderName: "Jo", band: "OVER_75", createdAt: "2026-11-03T00:00:00.000Z" },
];

test("owner payload before reveal has no claim fields", () => {
  assert.equal(ownerSeesClaims(adultList, "ada"), false);
  const view = ownerGiftView(gift, claims, false);
  assert.equal(Object.hasOwn(view, "slots"), false);
  assert.equal(Object.hasOwn(view, "openCount"), false);
  assert.equal(JSON.stringify(view).includes("Sam"), false);
  assert.equal(JSON.stringify(view).includes("shopper"), false);
  const list = shapeMyList(adultList, [gift], claims, "ada");
  assert.equal(JSON.stringify(list).includes("Sam"), false);
  assert.equal(list.gifts[0].slots, undefined);
});

test("owner payload after reveal names the buyer of a purchased gift and hides reserved names", () => {
  const revealed = { ...adultList, revealedAt: "2026-12-26T00:00:00.000Z" };
  assert.equal(ownerSeesClaims(revealed, "ada"), true);
  const view = ownerGiftView(gift, claims, true);
  assert.deepEqual(view.slots, [
    { index: 1, status: "OPEN" },
    { index: 2, status: "OPEN" },
  ]);
  assert.equal(JSON.stringify(view).includes("Sam"), false);
  const purchased = ownerGiftView(
    gift,
    [{ giftId: "g1", slot: 1, status: "PURCHASED", shopperId: "sam", shopperName: "Sam", claimId: "c1" }],
    true,
  );
  assert.equal(purchased.slots[0].status, "PURCHASED");
  assert.equal(purchased.slots[0].shopperName, "Sam");
  const list = shapeMyList(revealed, [gift], claims, "ada");
  assert.equal(JSON.stringify(list).includes("Sam"), false);
  assert.equal(list.gifts[0].slots[0].status, "OPEN");
  const bought = shapeMyList(
    revealed,
    [gift],
    [{ giftId: "g1", slot: 1, status: "PURCHASED", shopperId: "sam", shopperName: "Sam", claimId: "c1" }],
    "ada",
  );
  assert.equal(bought.gifts[0].slots[0].shopperName, "Sam");
});

test("shopper and managing adult payloads include who claimed the gift", () => {
  const shopper = shopperGiftView(gift, claims, "sam", "nicelist-20", false);
  assert.equal(shopper.slots[0].shopperName, "Sam");
  assert.equal(shopper.slots[0].shopperNote, "the blue one");
  assert.equal(shopper.slots[0].mine, true);
  assert.equal(shopper.openCount, 1);
  assert.equal(shopper.url.includes("tag=nicelist-20"), true);
  assert.equal(shopper.url.includes("ascsubtag=c1"), true);

  const child = {
    ...adultList,
    id: "child-list",
    recipientId: "kid",
    recipientName: "Kid",
    isChild: true,
    managerIds: ["ada", "beau"],
  };
  const managed = shapeMyList(child, [gift], claims, "ada");
  assert.equal(managed.managing, true);
  assert.equal(managed.gifts[0].shopperSlots[0].shopperName, "Sam");
  assert.equal(managed.gifts[0].slots, undefined);

  const guest = shapeGuestList(adultList, [gift], claims, "nicelist-20");
  assert.equal(JSON.stringify(guest).includes("Sam"), false);
  assert.equal(guest.gifts[0].reservedCount, 1);
  assert.equal(guest.gifts[0].openCount, 1);
  assert.equal(guest.gifts[0].url.includes("ascsubtag"), false);

  const signedOut = shapeShopperList(adultList, [gift], claims, "jo", [], "nicelist-20");
  assert.equal(signedOut.openCount, 1);
  assert.equal(signedOut.gifts[0].slots[0].shopperName, "Sam");
  assert.equal(shapeShopperList({ ...adultList, visibility: "PRIVATE" }, [gift], claims, "jo", [], ""), null);
});

test("a second reserve of the last quantity is already taken", () => {
  const open = [{ giftId: "g1", slot: 1, status: "OPEN", claimId: "c1" }];
  assert.equal(pickReserve(open, "sam").action, "reserve");
  const held = [{ giftId: "g1", slot: 1, status: "RESERVED", shopperId: "sam", claimId: "c1" }];
  const again = pickReserve(held, "sam");
  assert.equal(again.action, "return");
  assert.equal(again.claimId, "c1");
  const full = [{ giftId: "g1", slot: 1, status: "RESERVED", shopperId: "jo", claimId: "c1" }];
  assert.equal(pickReserve(full, "sam").action, "taken");
});

test("gift validation and associate tags follow the trial rules", () => {
  assert.equal(validateGiftInput({ kind: "PRODUCT", url: "" }).error, "A product needs a link.");
  assert.equal(validateGiftInput({ kind: "CUSTOM", title: "" }).error, "A title is required.");
  assert.equal(validateGiftInput({ kind: "PRODUCT", url: "https://shop.example/sweater" }).error, null);
  assert.equal(
    appendAssociate("https://shop.example/sweater", "nicelist-20", "c1"),
    "https://shop.example/sweater",
  );
});

test("lowering quantity keeps claimed slots and never tells the owner a gift is taken", () => {
  const mixed = [
    { slot: 1, sk: "g1#0001", status: "RESERVED", shopperId: "sam", giftId: "g1" },
    { slot: 2, sk: "g1#0002", status: "OPEN", giftId: "g1" },
    { slot: 3, sk: "g1#0003", status: "PURCHASED", shopperId: "jo", giftId: "g1" },
  ];
  const dropToOne = claimQuantityChange(mixed, 1, "g1", []);
  assert.equal(dropToOne.error, null);
  assert.deepEqual(
    dropToOne.remove.map((row) => row.slot),
    [2],
  );
  const allClaimed = [
    { slot: 1, sk: "g1#0001", status: "RESERVED", shopperId: "sam", giftId: "g1" },
    { slot: 2, sk: "g1#0002", status: "RESERVED", shopperId: "jo", giftId: "g1" },
  ];
  const dropBelowClaimed = claimQuantityChange(allClaimed, 1, "g1", []);
  assert.equal(dropBelowClaimed.error, null);
  assert.deepEqual(dropBelowClaimed.remove, []);
});

test("idea context and rating line omit shopper identity", () => {
  const context = ideaContext([gift], "MID", { displayName: "Kid", standingNote: "no wool" });
  assert.equal(context.gifts[0].title, "Sweater");
  assert.equal(JSON.stringify(context).includes("Sam"), false);
  assert.equal(ratingLine(9, 45), null);
  assert.equal(ratingLine(10, 50), "People who received this rated it 5 stars.");
});

test("pokes matrix: editor sees all open pokes even before reveal, shopper sees own only, guest sees none", () => {
  const editorBeforeReveal = shapeMyList(adultList, [gift], claims, "ada", "nicelist-20", pokes);
  assert.equal(editorBeforeReveal.pokes.length, 2);
  assert.equal(editorBeforeReveal.pokes[0].senderName, "Sam");
  assert.equal(editorBeforeReveal.pokes[0].band, "UNDER_25");
  assert.equal(editorBeforeReveal.gifts[0].slots, undefined);

  const shopperSam = shapeShopperList(adultList, [gift], claims, "sam", ["ada"], "nicelist-20", pokes);
  assert.equal(shopperSam.myPokes.length, 1);
  assert.equal(shopperSam.myPokes[0].band, "UNDER_25");
  assert.equal(JSON.stringify(shopperSam.myPokes).includes("Jo"), false);

  const shopperOther = shapeShopperList(adultList, [gift], claims, "pat", ["ada"], "nicelist-20", pokes);
  assert.deepEqual(shopperOther.myPokes, []);

  const guest = shapeGuestList(adultList, [gift], claims, "nicelist-20");
  assert.equal(Object.hasOwn(guest, "pokes"), false);
  assert.equal(Object.hasOwn(guest, "myPokes"), false);

  const threeCheap = [
    { ...gift, id: "a", price: 1000 },
    { ...gift, id: "b", price: 1500 },
    { ...gift, id: "c", price: 2000 },
  ];
  const filtered = visiblePokes(pokes, threeCheap);
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].band, "OVER_75");
});

test("poke eligibility and idempotence", () => {
  assert.equal(canPoke(adultList, [gift], "sam", ["ada"], "UNDER_25"), true);
  assert.equal(canPoke(adultList, [gift], "ada", ["ada"], "UNDER_25"), false);
  assert.equal(canPoke(adultList, [gift], "stranger", [], "UNDER_25"), false);
  assert.equal(canPoke({ ...adultList, visibility: "PRIVATE" }, [gift], "sam", ["ada"], "UNDER_25"), false);
  const fullBand = [
    { ...gift, id: "a", price: 1000 },
    { ...gift, id: "b", price: 1500 },
    { ...gift, id: "c", price: 2000 },
  ];
  assert.equal(canPoke(adultList, fullBand, "sam", ["ada"], "UNDER_25"), false);

  const childList = { ...adultList, id: "c1", recipientId: "kid", isChild: true, managerIds: ["ada", "beau"] };
  assert.equal(canPoke(childList, [gift], "sam", ["beau"], "UNDER_25"), true);
  assert.equal(canPoke(childList, [gift], "beau", ["ada"], "UNDER_25"), false);

  assert.equal(pickPoke(pokes, "sam", "UNDER_25").action, "existing");
  assert.equal(pickPoke(pokes, "sam", "MID").action, "create");
});

test("purchased suggestions and received gifts are hidden before reveal and expose source after reveal", () => {
  const inbox = [{ sk: "INBOX#plan-1", title: "Blackhawks tickets" }];
  const claimed = [{ giftId: "g1", slot: 1, status: "PURCHASED" }];
  assert.deepEqual(shapeReceived([gift], claimed, inbox, [], false), []);
  const after = shapeReceived([gift], claimed, inbox, [], true);
  assert.equal(after.length, 2);
  assert.equal(after.find((r) => r.id === "g1").source, "WISHLIST");
  assert.equal(after.find((r) => r.id === "plan-1").source, "SUGGESTION");
});

test("open-list check returns not-found before reveal or recipient errors", () => {
  const privateRevealed = { ...adultList, visibility: "PRIVATE", revealedAt: "2026-12-25T00:00:00.000Z" };
  assert.equal(openListError(privateRevealed, "stranger", []), "This list wasn't found.");
  const friendsOwn = { ...adultList, visibility: "FRIENDS" };
  assert.equal(openListError(friendsOwn, "stranger", []), "This list wasn't found.");
  assert.equal(openListError(adultList, "ada", []), "You can't claim a gift on your own list.");
  const publicRevealed = { ...adultList, revealedAt: "2026-12-25T00:00:00.000Z" };
  assert.equal(openListError(publicRevealed, "sam", ["ada"]), "This list is revealed.");
});

test("re-rating a gift adjusts the aggregate by the delta", () => {
  assert.deepEqual(ratingDelta(null, 5), { countDelta: 1, sumDelta: 5 });
  assert.deepEqual(ratingDelta(3, 5), { countDelta: 0, sumDelta: 2 });
});

test("delete windows split claims and gifts into 25-item DynamoDB batches", () => {
  const sixty = Array.from({ length: 60 }, (_, idx) => ({ sk: `k-${idx}` }));
  const windows = deleteWindows(sixty, 3);
  assert.equal(windows.length, 3);
  assert.equal(windows[0].length, 25);
  assert.equal(windows[1].length, 25);
  assert.equal(windows[2].length, 10);
});

test("profile names override stored snapshots and shopping total includes held wishlist claims", () => {
  const profiles = { sam: "Sam Renamed", ada: "Ada Lovelace" };
  const shopper = shapeShopperList(adultList, [gift], claims, "jo", ["ada"], "nicelist-20", [], profiles);
  assert.equal(shopper.recipientName, "Ada Lovelace");
  assert.equal(shopper.gifts[0].slots[0].shopperName, "Sam Renamed");

  const rows = [
    { sk: "LIST", name: "Christmas 2026" },
    { sk: "PERSON#p1", personId: "p1", name: "Ada", personKind: "FRIEND", refId: "ada" },
    { sk: "PLAN#p1#pl1", giftId: "pl1", personId: "p1", kind: "CUSTOM", title: "Book", price: 2000, purchased: false },
  ];
  const shaped = shapeShopping(rows, [{ price: 4000 }]);
  assert.equal(shaped.id, "primary");
  assert.equal(shaped.totalCents, 6000);

  const second = shapeShopping(
    rows.concat([
      { sk: "LIST#birthday", listId: "birthday", name: "Birthday" },
      { sk: "PERSON#birthday#p2", listId: "birthday", personId: "p2", name: "Jo", personKind: "NAME" },
    ]),
    undefined,
    "birthday",
  );
  assert.equal(second.name, "Birthday");
  assert.equal(second.people.length, 1);
  assert.equal(shapeShopping(rows, undefined, "primary").people.length, 1);
});

test("contributions stay hidden from the owner until reveal and guests see progress without names", () => {
  const funded = { ...gift, kind: "CUSTOM", url: "", goalCents: 20000 };
  const contributions = [
    { id: "pay1", giftId: "g1", status: "PAID", amountCents: 5000, feeCents: 175, shopperName: "Sam" },
  ];
  const before = ownerGiftView(funded, claims, false, { contributions });
  assert.equal(before.goalCents, 20000);
  assert.equal(Object.hasOwn(before, "contributedCents"), false);
  assert.equal(JSON.stringify(before).includes("Sam"), false);
  const after = ownerGiftView(funded, claims, true, { contributions });
  assert.equal(after.contributedCents, 5000);
  assert.equal(after.netCents, 4825);
  assert.equal(after.contributors[0].displayName, "Sam");
  const guest = guestGiftView(funded, claims, "", contributions);
  assert.equal(guest.contributedCents, 5000);
  assert.equal(Object.hasOwn(guest, "contributors"), false);
  assert.equal(JSON.stringify(guest).includes("Sam"), false);
  const shopper = shopperGiftView(funded, claims, "jo", "", false, {}, contributions);
  assert.equal(shopper.contributors[0].displayName, "Sam");
  assert.equal(validateGiftInput({ kind: "EXPERIENCE", title: "Tickets", timingPhrase: "ANYTIME", goalCents: 100 }).error, "Only a custom gift can collect money.");
});

test("a past season is read-only and the next shopping list keeps people without last year's plans", () => {
  assert.equal(seasonLockError({ readOnly: true, year: 2026 }), "This season is read-only.");
  assert.equal(seasonLockError({ readOnly: false, year: 2027 }), null);
  const rows = [
    { sk: "LIST#2027", name: "Christmas 2027" },
    { sk: "PERSON#p1", personId: "p1", name: "Ada", personKind: "FRIEND", refId: "ada", standingNote: "no wool" },
    { sk: "PLAN#2026#p1#pl1", giftId: "pl1", personId: "p1", kind: "CUSTOM", title: "Book", price: 2000, purchased: true },
    { sk: "GIVEN#2026#p1#c1", claimId: "c1", personId: "p1", title: "Sweater", price: 4000, on: true },
    { sk: "AGAIN#2026#c9", claimId: "c9", personId: "p1", title: "Cocoa", price: 800, on: true },
  ];
  const shaped = shapeShopping(rows, [], 2027);
  assert.equal(shaped.year, 2027);
  assert.equal(shaped.people[0].standingNote, "no wool");
  assert.equal(shaped.plannedGifts.length, 0);
  assert.equal(shaped.totalCents, 0);
  assert.equal(shaped.lastYearTotalCents, 6000);
  assert.equal(shaped.history[0].againNextYear, true);
  assert.equal(shaped.history[0].title, "Sweater");
});

test("claim mail goes to friends and other adults, never the recipient or the buyer", () => {
  const adult = claimMailUserIds(adultList, ["sam", "jo"], "sam");
  assert.deepEqual(adult, ["jo"]);
  const child = {
    ...adultList,
    recipientId: "kid",
    managerIds: ["ada", "beau"],
    visibility: "FRIENDS",
  };
  assert.deepEqual(claimMailUserIds(child, ["sam"], "sam"), ["ada", "beau"]);
  const hidden = { ...adultList, visibility: "PRIVATE" };
  assert.deepEqual(claimMailUserIds(hidden, ["sam", "jo"], "beau"), []);
});

test("resolver manifest creates profile rows on sign-in and claim writes", () => {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const manifest = JSON.parse(fs.readFileSync(path.join(here, "../resolver-src/manifest.json"), "utf8"));
  for (const field of ["Query.myLists", "Mutation.reserveGift", "Mutation.setPurchased"]) {
    assert.deepEqual(manifest.pipelines[field].slice(0, 2), ["getProfile", "putProfileIfMissing"]);
  }
  assert.deepEqual(manifest.pipelines["Mutation.setAvatar"], ["getProfile", "setAvatar"]);
  assert.equal(manifest.pipelines["Query.friends"].at(-1), "batchProfiles");
});

test("an illustration id must be one of the fixed set", () => {
  assert.equal(validateAvatarId("selfie").error, "Choose a picture.");
  assert.equal(validateAvatarId("gift").value, "gift");
});

test("shopper and guest payloads carry illustrations without showing a shopper to the owner or a guest", () => {
  const profiles = {
    sam: { displayName: "Sam Renamed", avatarId: "stocking" },
    ada: { displayName: "Ada Lovelace", avatarId: "gift" },
    kid: { displayName: "Kid", avatarId: "holly" },
  };
  const shopper = shapeShopperList(adultList, [gift], claims, "jo", ["ada"], "nicelist-20", pokes, profiles);
  assert.equal(shopper.recipientAvatarId, "gift");
  assert.equal(shopper.gifts[0].slots[0].shopperName, "Sam Renamed");
  assert.equal(shopper.gifts[0].slots[0].avatarId, "stocking");
  assert.equal(shopper.gifts[0].slots[1].avatarId, null);

  const owner = shapeMyList(adultList, [gift], claims, "ada", "nicelist-20", pokes, profiles);
  assert.equal(JSON.stringify(owner.gifts).includes("stocking"), false);
  assert.equal(JSON.stringify(owner.gifts).includes("Sam"), false);
  assert.equal(owner.pokes.find((poke) => poke.senderName === "Sam Renamed").avatarId, "stocking");

  const guest = shapeGuestList(adultList, [gift], claims, "nicelist-20", profiles);
  assert.equal(guest.recipientAvatarId, "gift");
  assert.equal(JSON.stringify(guest.gifts).includes("stocking"), false);
  assert.equal(JSON.stringify(guest).includes("Sam"), false);

  const child = { ...adultList, isChild: true, recipientId: "kid", recipientName: "Kid" };
  assert.equal(shapeGuestList(child, [gift], claims, "nicelist-20", profiles).recipientAvatarId, null);

  const friends = shapeFriends([{ sk: "FRIEND#sam", otherId: "sam", name: "Old Sam" }], profiles);
  assert.equal(friends.friends[0].displayName, "Sam Renamed");
  assert.equal(friends.friends[0].avatarId, "stocking");
});

const friendList = (id, extra = {}) => ({
  id,
  name: id,
  visibility: "FRIENDS",
  ownerId: "ada",
  recipientId: "ada",
  recipientName: "Ada",
  managerIds: ["ada"],
  createdAt: "2026-11-01T00:00:00.000Z",
  ...extra,
});

const idsOf = (lists) => lists.map((list) => list.id);

test("a friend's shopping person returns every list the shopper can open, not just one", () => {
  const items = [friendList("second", { createdAt: "2026-11-02T00:00:00.000Z" }), friendList("first")];
  const row = { personKind: "FRIEND", refId: "ada" };
  assert.deepEqual(idsOf(shoppingListsFor(items, row, "sam", ["ada"])), ["first", "second"]);
});

test("the stored row's personKind drives the privacy rules, so a private list never reaches the shopper", () => {
  const items = [friendList("secret", { visibility: "PRIVATE" }), friendList("open", { visibility: "PUBLIC" })];
  const stored = { personKind: "FRIEND", refId: "ada" };
  assert.deepEqual(idsOf(shoppingListsFor(items, stored, "sam", ["ada"])), ["open"]);
  assert.deepEqual(idsOf(shoppingListsFor(items, { kind: "FRIEND" }, "sam", ["ada"])), ["open"]);
});

test("friends-only lists need a friendship and public lists do not", () => {
  const items = [friendList("friends"), friendList("public", { visibility: "PUBLIC" })];
  const row = { personKind: "FRIEND", refId: "ada" };
  assert.deepEqual(idsOf(shoppingListsFor(items, row, "sam", [])), ["public"]);
  assert.deepEqual(idsOf(shoppingListsFor(items, row, "sam", ["ada"])), ["friends", "public"]);
});

test("a co-manager of a friends-only list can open it without being the owner's friend", () => {
  const items = [friendList("shared", { managerIds: ["ada", "sam"] })];
  assert.deepEqual(idsOf(shoppingListsFor(items, { personKind: "FRIEND" }, "sam", [])), ["shared"]);
});

test("a shopper's own lists never appear under themselves", () => {
  const items = [friendList("mine", { ownerId: "sam", recipientId: "sam", managerIds: ["sam"], visibility: "PUBLIC" })];
  assert.deepEqual(shoppingListsFor(items, { personKind: "FRIEND" }, "sam", []), []);
});

test("a child on the shopping list only shows lists the shopper manages", () => {
  const kid = (id, managerIds) => friendList(id, { recipientId: "kid", isChild: true, managerIds, visibility: "PUBLIC" });
  const items = [kid("managed", ["ada", "sam"]), kid("stranger", ["ada"])];
  assert.deepEqual(idsOf(shoppingListsFor(items, { personKind: "CHILD", refId: "kid" }, "sam", [])), ["managed"]);
});

test("a name-only person and an unknown kind never load lists", () => {
  const items = [friendList("open", { visibility: "PUBLIC" })];
  assert.deepEqual(shoppingListsFor(items, { personKind: "NAME" }, "sam", ["ada"]), []);
  assert.deepEqual(shoppingListsFor(items, {}, "sam", ["ada"]), []);
  assert.deepEqual(shoppingListsFor(items, { personKind: "FRIEND" }, null, ["ada"]), []);
});

test("shopping lists are ordered current season first, past seasons last, then by creation and id", () => {
  const items = [
    friendList("old", { year: 2025, readOnly: true, createdAt: "2025-11-01T00:00:00.000Z" }),
    friendList("b", { year: 2026, createdAt: "2026-11-02T00:00:00.000Z" }),
    friendList("a2", { year: 2026, createdAt: "2026-11-01T00:00:00.000Z" }),
    friendList("a1", { year: 2026, createdAt: "2026-11-01T00:00:00.000Z" }),
  ];
  const row = { personKind: "FRIEND" };
  const expected = ["a1", "a2", "b", "old"];
  assert.deepEqual(idsOf(shoppingListsFor(items, row, "sam", ["ada"])), expected);
  assert.deepEqual(idsOf(shoppingListsFor(items.slice().reverse(), row, "sam", ["ada"])), expected);
});

test("a requested list is used only when it is one the shopper can open", () => {
  const items = [friendList("secret", { visibility: "PRIVATE" }), friendList("one"), friendList("two")];
  const lists = shoppingListsFor(items, { personKind: "FRIEND" }, "sam", ["ada"]);
  assert.equal(pickShoppingList(lists, undefined).id, "one");
  assert.equal(pickShoppingList(lists, "two").id, "two");
  assert.equal(pickShoppingList(lists, "secret"), null);
  assert.equal(pickShoppingList(lists, "missing"), null);
  assert.equal(pickShoppingList([], undefined), null);
});

test("shapeShoppingPerson lists every eligible list and tags each gift with its list", () => {
  const rows = [{ id: "g1", kind: "CUSTOM", title: "Kettle", quantity: 1 }];
  const open = [{ giftId: "g1", slot: 1, status: "OPEN", claimId: "c1" }];
  const lists = [friendList("one"), friendList("two", { revealedAt: "2026-12-26T00:00:00.000Z", readOnly: true })];
  const shaped = shapeShoppingPerson("p1", "one", rows, open, "sam", "tag", [], {}, [], lists);
  assert.deepEqual(shaped.lists, [
    { id: "one", name: "one", revealed: false, readOnly: false },
    { id: "two", name: "two", revealed: true, readOnly: true },
  ]);
  assert.equal(shaped.listId, "one");
  assert.equal(shaped.gifts[0].listId, "one");
  const none = shapeShoppingPerson("p1", null, [], [], "sam", "tag", [], {}, [], []);
  assert.deepEqual(none, { personId: "p1", listId: null, lists: [], gifts: [], openCount: 0, myPokes: [] });
});

test("only a real friend or a managed child can be added to a shopping list", () => {
  assert.equal(shoppingPersonAllowed("NAME", undefined, []), true);
  assert.equal(shoppingPersonAllowed("FRIEND", "ada", [{ sk: "FRIEND#ada" }]), true);
  assert.equal(shoppingPersonAllowed("FRIEND", "ada", []), false);
  assert.equal(shoppingPersonAllowed("FRIEND", "ada", [{ sk: "FRIEND#bo" }]), false);
  assert.equal(shoppingPersonAllowed("FRIEND", "ada", [{ sk: "CHILD#ada" }]), false);
  assert.equal(shoppingPersonAllowed("FRIEND", undefined, [{ sk: "FRIEND#undefined" }]), false);
  assert.equal(shoppingPersonAllowed("CHILD", "kid", [{ sk: "CHILD#kid" }]), true);
  assert.equal(shoppingPersonAllowed("CHILD", "kid", [{ sk: "COMANAGER#kid" }]), true);
  assert.equal(shoppingPersonAllowed("CHILD", "kid", [{ sk: "FRIEND#kid" }]), false);
  assert.equal(shoppingPersonAllowed("CHILD", "kid", []), false);
});

test("adding a shopping person checks the relationship before the write", () => {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const manifest = JSON.parse(fs.readFileSync(path.join(here, "../resolver-src/manifest.json"), "utf8"));
  const steps = manifest.pipelines["Mutation.addShoppingPerson"];
  assert.ok(steps.indexOf("checkShoppingPerson") !== -1);
  assert.ok(steps.indexOf("checkShoppingPerson") < steps.indexOf("shoppingWrite"));
  const reads = manifest.pipelines["Query.shoppingPerson"];
  assert.ok(reads.indexOf("queryFriendIds") < reads.indexOf("queryRecipientLists"));
});
