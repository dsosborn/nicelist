import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  AMAZON_OWNER_PRICE_ALLOWED,
  appendAssociate,
  bandOf,
  canPoke,
  claimMailUserIds,
  claimQuantityChange,
  creditCancelError,
  creditLockError,
  defaultAvatarId,
  deleteWindows,
  displayPrice,
  giftBand,
  guestGiftView,
  ideaContext,
  isThin,
  listSummary,
  openListError,
  ownerGiftView,
  profileView,
  ownerSeesClaims,
  pickPoke,
  pickReserve,
  pickShoppingList,
  ratingDelta,
  ratingLine,
  retailerMedia,
  seasonLockError,
  shapeFriends,
  guestShareState,
  shapeGuestList,
  shapeMyList,
  shapeReceived,
  shapeShopperList,
  shapeShopping,
  shapeShoppingPerson,
  shapeThankYouList,
  shopperGiftView,
  shoppingListsFor,
  shoppingPersonAllowed,
  thanksGiverIds,
  validateAvatarId,
  validateFromLabel,
  validateGiftInput,
  giftSaveInput,
  cleanStoredUrl,
  giftUrlOk,
  storedHost,
  isAmazonStoredHost,
  visiblePokes,
} from "./rules.mjs";
import {
  amazonProductUrl,
  canonicalAmazonUrl,
  clientGiftUrl,
  isAmazonProduct,
  isAmazonShortUrl,
  isAmazonUrl,
  parseGiftUrl,
} from "../lambda/product/amazon.mjs";

const SHOP_URL = "https://shop.example.com/p/1";

const gift = {
  id: "g1",
  kind: "PRODUCT",
  title: "Sweater",
  url: "https://www.amazon.com/dp/B00TEST123",
  amazon: true,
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

test("owner payload after reveal shows purchased quantities without buyer names", () => {
  const revealed = { ...adultList, revealedAt: "2026-12-26T00:00:00.000Z" };
  assert.equal(ownerSeesClaims(revealed, "ada"), true);
  const view = ownerGiftView(gift, claims, true);
  assert.deepEqual(view.slots, [
    { index: 1, status: "RESERVED" },
    { index: 2, status: "OPEN" },
  ]);
  assert.equal(JSON.stringify(view).includes("Sam"), false);
  const purchased = ownerGiftView(
    gift,
    [{ giftId: "g1", slot: 1, status: "PURCHASED", shopperId: "sam", shopperName: "Sam", claimId: "c1" }],
    true,
  );
  assert.equal(purchased.slots[0].status, "PURCHASED");
  assert.equal(Object.hasOwn(purchased.slots[0], "shopperName"), false);
  assert.equal(JSON.stringify(purchased).includes("Sam"), false);
  const list = shapeMyList(revealed, [gift], claims, "ada");
  assert.equal(JSON.stringify(list).includes("Sam"), false);
  assert.equal(list.gifts[0].slots[0].status, "RESERVED");
  const bought = shapeMyList(
    revealed,
    [gift],
    [{ giftId: "g1", slot: 1, status: "PURCHASED", shopperId: "sam", shopperName: "Sam", claimId: "c1" }],
    "ada",
  );
  assert.equal(bought.gifts[0].slots[0].status, "PURCHASED");
  assert.equal(Object.hasOwn(bought.gifts[0].slots[0], "shopperName"), false);
  assert.equal(JSON.stringify(bought).includes("Sam"), false);
});

test("owner payload after reveal tells purchased, reserved, and open quantities apart with no identity", () => {
  const triple = { ...gift, quantity: 3 };
  const rows = [
    { giftId: "g1", slot: 1, status: "PURCHASED", shopperId: "sam", shopperName: "Sam", shopperNote: "Sam's note", claimId: "c1", credit: true, fromLabel: "Sam's crew" },
    { giftId: "g1", slot: 2, status: "RESERVED", shopperId: "sam", shopperName: "Sam", claimId: "c2" },
    { giftId: "g1", slot: 3, status: "OPEN", claimId: "c3" },
  ];
  const view = ownerGiftView(triple, rows, true);
  assert.deepEqual(view.slots, [
    { index: 1, status: "PURCHASED" },
    { index: 2, status: "RESERVED" },
    { index: 3, status: "OPEN" },
  ]);
  assert.equal(JSON.stringify(view).includes("Sam"), false);
  const hidden = ownerGiftView(triple, rows, false);
  assert.equal(Object.hasOwn(hidden, "slots"), false);
  assert.equal(JSON.stringify(hidden).includes("Sam"), false);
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
    { ...gift, id: "a", url: SHOP_URL, amazon: false, price: 1000 },
    { ...gift, id: "b", url: SHOP_URL, amazon: false, price: 1500 },
    { ...gift, id: "c", url: SHOP_URL, amazon: false, price: 2000 },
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
    { ...gift, id: "a", url: SHOP_URL, amazon: false, price: 1000 },
    { ...gift, id: "b", url: SHOP_URL, amazon: false, price: 1500 },
    { ...gift, id: "c", url: SHOP_URL, amazon: false, price: 2000 },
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
  assert.equal(Object.hasOwn(after, "contributors"), false);
  assert.equal(JSON.stringify(after).includes("Sam"), false);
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
  assert.deepEqual(manifest.pipelines["Mutation.setAvatar"], ["getProfile", "putProfileIfMissing", "setAvatar"]);
  assert.deepEqual(manifest.pipelines["Mutation.updateProfile"], ["getProfile", "putProfileIfMissing", "updateProfile"]);
  assert.equal(manifest.pipelines["Query.friends"].at(-1), "batchProfiles");
});

test("an illustration id must be one of the fixed set", () => {
  assert.equal(validateAvatarId("selfie").error, "Choose a picture.");
  assert.equal(validateAvatarId("gift").value, "gift");
});

test("a default illustration is stable and stays inside the fixed set", () => {
  const first = defaultAvatarId("user-ada");
  assert.equal(first, defaultAvatarId("user-ada"));
  assert.equal(validateAvatarId(first).value, first);
  assert.equal(validateAvatarId(defaultAvatarId("")).value, defaultAvatarId(""));
  assert.notEqual(defaultAvatarId("user-ada"), defaultAvatarId("user-sam"));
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

const revealedList = { ...adultList, revealedAt: "2026-12-26T00:00:00.000Z" };
const openedList = { ...revealedList, thanksOpenedAt: "2026-12-26T01:00:00.000Z" };
const mug = { id: "mug", kind: "CUSTOM", title: "Mug", quantity: 2 };
const book = { id: "book", kind: "CUSTOM", title: "Book", quantity: 1 };
const scarf = { id: "scarf", kind: "CUSTOM", title: "Scarf", quantity: 1 };
const thanksGifts = [mug, book, scarf];
const thanksProfiles = {
  sam: { displayName: "Sam", avatarId: "tree" },
  jo: { displayName: "Jo", avatarId: "star" },
  pat: { displayName: "Pat", avatarId: "holly" },
};

function bought(giftId, slot, shopperId, extra) {
  return {
    giftId: giftId,
    slot: slot,
    status: "PURCHASED",
    shopperId: shopperId,
    shopperName: shopperId.toUpperCase(),
    claimId: "claim-" + giftId + "-" + slot,
    ...extra,
  };
}

const thanksClaims = [
  bought("mug", 1, "sam", { fromLabel: "the Smith family" }),
  bought("mug", 2, "jo", { credit: false }),
  { giftId: "scarf", slot: 1, status: "RESERVED", shopperId: "lee", shopperName: "Lee", claimId: "claim-scarf-1" },
  bought("book", 1, "pat"),
];

function thanks(over) {
  const args = {
    list: openedList,
    gifts: thanksGifts,
    claims: thanksClaims,
    contributions: [],
    profiles: thanksProfiles,
    friendIds: ["sam", "jo", "pat", "lee"],
    userId: "ada",
    ...over,
  };
  return shapeThankYouList(
    args.list,
    args.gifts,
    args.claims,
    args.contributions,
    args.profiles,
    args.friendIds,
    args.userId,
  );
}

test("thank-you list groups gifts by giver and honors the from label", () => {
  const result = thanks({});
  assert.equal(result.listId, "list-1");
  assert.equal(result.openedAt, openedList.thanksOpenedAt);
  const [sam, pat, surprise, unconfirmed] = result.groups;
  assert.equal(result.groups.length, 4);
  assert.deepEqual(
    [sam.kind, sam.label, sam.avatarId, sam.thanked],
    ["GIVER", "the Smith family", "tree", false],
  );
  assert.deepEqual(sam.rows, [{ id: "mug#0001", giftId: "mug", title: "Mug", count: 1, amountCents: null }]);
  assert.deepEqual([pat.kind, pat.label], ["GIVER", "Pat"]);
  assert.deepEqual(surprise.rows.map((row) => row.id), ["mug#0002"]);
  assert.deepEqual(unconfirmed.rows.map((row) => row.id), ["scarf#0001"]);
});

test("a buyer of several slots gets one row with a count and different buyers get separate groups", () => {
  const claimsTwo = [bought("mug", 1, "sam"), bought("mug", 2, "sam"), bought("book", 1, "sam")];
  const same = thanks({ claims: claimsTwo });
  assert.equal(same.groups.length, 1);
  assert.deepEqual(
    same.groups[0].rows.map((row) => [row.giftId, row.count]),
    [["mug", 2], ["book", 1]],
  );
  const split = thanks({ claims: [bought("mug", 1, "sam"), bought("mug", 2, "jo")] });
  assert.deepEqual(split.groups.map((group) => group.label), ["Sam", "Jo"]);
  assert.deepEqual(split.groups.map((group) => group.rows.length), [1, 1]);
});

test("opted-out and reserved claims stay anonymous and are never merged", () => {
  const claimsOut = [
    bought("mug", 1, "sam", { credit: false, fromLabel: "the Smith family" }),
    bought("mug", 2, "sam", { credit: false }),
    bought("book", 1, "jo", { credit: false }),
    { giftId: "scarf", slot: 1, status: "RESERVED", shopperId: "lee", shopperName: "Lee", fromLabel: "Lee's crew", claimId: "c-lee" },
  ];
  const result = thanks({ claims: claimsOut });
  const [surprise, unconfirmed] = result.groups;
  assert.equal(result.groups.length, 2);
  assert.deepEqual(
    [surprise.id, surprise.kind, surprise.label, surprise.avatarId, surprise.thanked],
    ["surprise", "SURPRISE", "From someone who wanted to stay a surprise", null, null],
  );
  assert.deepEqual(surprise.rows.map((row) => [row.id, row.count]), [["mug#0001", 1], ["mug#0002", 1], ["book#0001", 1]]);
  assert.deepEqual(
    [unconfirmed.id, unconfirmed.kind, unconfirmed.label, unconfirmed.thanked],
    ["unconfirmed", "UNCONFIRMED", "Reserved, never marked bought", null],
  );
  const json = JSON.stringify(result);
  for (const secret of ["sam", "Sam", "SAM", "jo", "Jo", "lee", "Lee", "Smith", "claim", "c-lee", "tree", "star"]) {
    assert.equal(json.includes(secret), false, secret);
  }
});

test("deleted accounts and people who are no longer friends show as a friend and ignore the label", () => {
  const noProfile = thanks({ profiles: { jo: thanksProfiles.jo, pat: thanksProfiles.pat } });
  assert.deepEqual([noProfile.groups[0].kind, noProfile.groups[0].label, noProfile.groups[0].avatarId], ["FRIEND", "A friend", null]);
  assert.equal(JSON.stringify(noProfile).includes("Smith"), false);
  const unfriended = thanks({ friendIds: ["jo", "lee"], profiles: { ...thanksProfiles } });
  assert.deepEqual(unfriended.groups.map((group) => [group.kind, group.label]).slice(0, 2), [
    ["FRIEND", "A friend"],
    ["FRIEND", "A friend"],
  ]);
  const json = JSON.stringify(unfriended);
  assert.equal(json.includes("Sam"), false);
  assert.equal(json.includes("Pat"), false);
  assert.equal(json.includes("Smith"), false);
  assert.equal(json.includes("sam"), false);
  assert.deepEqual(unfriended.groups.map((group) => group.id).slice(0, 2), ["giver-1", "giver-2"]);
});

test("list managers are named even when they are not the viewer's friends", () => {
  const child = {
    ...openedList,
    id: "kid-list",
    recipientId: "kid",
    isChild: true,
    ownerId: "ada",
    managerIds: ["ada", "beau"],
  };
  const result = thanks({
    list: child,
    claims: [bought("mug", 1, "beau")],
    profiles: { beau: { displayName: "Beau", avatarId: "gift" } },
    friendIds: [],
  });
  assert.deepEqual([result.groups[0].kind, result.groups[0].label], ["GIVER", "Beau"]);
});

test("the thanked flag comes from the list and surprise or unconfirmed groups have none", () => {
  const marked = thanks({ list: { ...openedList, thankedGroups: ["giver-2", "surprise"] } });
  assert.deepEqual(marked.groups.map((group) => group.thanked), [false, true, null, null]);
  const none = thanks({ list: { ...openedList, thankedGroups: undefined } });
  assert.equal(none.groups[0].thanked, false);
});

test("thank-you list is closed until opened and only for list managers", () => {
  assert.equal(thanks({ list: revealedList }), null);
  assert.equal(thanks({ userId: "sam" }), null);
  assert.equal(thanks({ list: null }), null);
});

test("contributions are summed per contributor per gift using the same name rules", () => {
  const contributions = [
    { id: "p1", giftId: "book", status: "PAID", amountCents: 1000, shopperId: "jo", shopperName: "Jo" },
    { id: "p2", giftId: "book", status: "PAID", amountCents: 500, shopperId: "jo", shopperName: "Jo" },
    { id: "p3", giftId: "book", status: "REFUNDED", amountCents: 900, shopperId: "jo", shopperName: "Jo" },
    { id: "p4", giftId: "scarf", status: "PAID", amountCents: 700, shopperId: "stranger", shopperName: "Stranger" },
  ];
  const result = thanks({ claims: [bought("mug", 1, "sam")], contributions: contributions });
  const [sam, jo, stranger] = result.groups;
  assert.equal(sam.label, "Sam");
  assert.deepEqual(jo.rows, [{ id: "book#0000", giftId: "book", title: "Book", count: 1, amountCents: 1500 }]);
  assert.equal(jo.label, "Jo");
  assert.deepEqual([stranger.kind, stranger.label, stranger.rows[0].amountCents], ["FRIEND", "A friend", 700]);
  assert.equal(JSON.stringify(result).includes("Stranger"), false);
  const merged = thanks({
    claims: [bought("book", 1, "jo")],
    contributions: contributions.slice(0, 1),
  });
  assert.deepEqual(merged.groups[0].rows, [{ id: "book#0001", giftId: "book", title: "Book", count: 1, amountCents: 1000 }]);
});

test("only people who may be named have their profiles fetched, givers first", () => {
  const ids = thanksGiverIds(
    openedList,
    thanksClaims,
    [{ status: "PAID", shopperId: "stranger" }, { status: "PAID", shopperId: "pat" }],
    ["sam", "pat"],
  );
  assert.deepEqual(ids, ["sam", "pat"]);
});

test("a from label is trimmed and limited to 80 characters", () => {
  assert.deepEqual(validateFromLabel("  the Smith family "), { error: null, value: "the Smith family" });
  assert.equal(validateFromLabel(undefined).value, "");
  assert.equal(validateFromLabel("x".repeat(81)).error, "That name is too long.");
  assert.equal(validateFromLabel("x".repeat(80)).error, null);
});

test("credit changes stay open after reveal and lock once the owner opens the thank-you list", () => {
  assert.equal(creditLockError(adultList, "sam", ["ada"]), null);
  assert.equal(creditLockError(revealedList, "sam", ["ada"]), null);
  assert.equal(creditLockError(openedList, "sam", ["ada"]), "The thank-you list is already open.");
  assert.equal(creditLockError(revealedList, "ada", []), "You can't change this on your own list.");
  assert.equal(creditLockError({ ...revealedList, readOnly: true }, "sam", []), "This season is read-only.");
  assert.equal(creditLockError({ ...revealedList, visibility: "PRIVATE" }, "sam", ["ada"]), "This list wasn't found.");
  assert.equal(creditLockError(null, "sam", []), "This list wasn't found.");
  const child = { ...revealedList, recipientId: "kid", managerIds: ["ada", "beau"] };
  assert.equal(creditLockError(child, "beau", []), null);
});

test("a cancelled credit transaction maps to a clear message", () => {
  assert.equal(
    creditCancelError([{ type: "ConditionalCheckFailed" }, { type: "None" }], ""),
    "The thank-you list is already open.",
  );
  assert.equal(
    creditCancelError([{ type: "None" }, { type: "ConditionalCheckFailed" }], ""),
    "That gift isn't yours to change.",
  );
  assert.equal(
    creditCancelError([], "Transaction cancelled, please refer cancellation reasons for specific reasons [None, ConditionalCheckFailed]"),
    "That gift isn't yours to change.",
  );
  assert.equal(creditCancelError([], "boom"), "Couldn't save that. Try again.");
});

test("shopper slots show credit and from label only on the caller's own claims", () => {
  const rows = [
    bought("mug", 1, "sam", { fromLabel: "the Smith family" }),
    bought("mug", 2, "jo", { credit: false, fromLabel: "Jo's crew" }),
  ];
  const sam = shopperGiftView(mug, rows, "sam", "", false);
  assert.deepEqual([sam.slots[0].credit, sam.slots[0].fromLabel], [true, "the Smith family"]);
  assert.deepEqual([sam.slots[1].credit, sam.slots[1].fromLabel], [null, null]);
  const lee = shopperGiftView(mug, rows, "lee", "", false);
  assert.equal(JSON.stringify(lee.slots).includes("Smith"), false);
  assert.equal(JSON.stringify(lee.slots).includes("crew"), false);
  assert.deepEqual(lee.slots.map((slot) => slot.credit), [null, null]);
  const jo = shopperGiftView(mug, rows, "jo", "", false);
  assert.equal(jo.slots[1].credit, false);
  const open = shopperGiftView(mug, [{ giftId: "mug", slot: 1, status: "OPEN", claimId: "c" }], "jo", "", false);
  assert.equal(open.slots[0].credit, null);
});

test("list summaries expose when the thank-you list was opened and shopper lists say whether credit is locked", () => {
  assert.equal(listSummary(revealedList).thanksOpenedAt, null);
  assert.equal(listSummary(openedList).thanksOpenedAt, openedList.thanksOpenedAt);
  const open = shapeShopperList(revealedList, [mug], [], "sam", ["ada"], "");
  assert.equal(open.creditLocked, false);
  const locked = shapeShopperList(openedList, [mug], [], "sam", ["ada"], "");
  assert.equal(locked.creditLocked, true);
  const mine = shapeMyList(openedList, [mug], [], "ada");
  assert.equal(mine.thanksOpenedAt, openedList.thanksOpenedAt);
});

test("owner payload never carries credit, labels, or buyer identities after reveal", () => {
  const rows = [bought("mug", 1, "sam", { fromLabel: "the Smith family" }), bought("mug", 2, "jo", { credit: false })];
  const view = shapeMyList(revealedList, [mug], rows, "ada");
  const json = JSON.stringify(view);
  for (const secret of ["Sam", "SAM", "Smith", "credit", "fromLabel", "shopperId"]) {
    assert.equal(json.includes(secret), false, secret);
  }
});

test("thank-you resolver pipelines are wired so the claim lock and shaping stay in order", () => {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const manifest = JSON.parse(fs.readFileSync(path.join(here, "../resolver-src/manifest.json"), "utf8"));
  const open = manifest.pipelines["Mutation.openThankYouList"];
  assert.ok(open.indexOf("thanksOpen") !== -1);
  assert.ok(open.indexOf("thanksOpen") < open.indexOf("queryClaims"));
  assert.equal(open.at(-1), "shapeThanks");
  assert.equal(manifest.pipelines["Query.thankYouList"].at(-1), "shapeThanks");
  assert.deepEqual(manifest.pipelines["Mutation.setThanked"], ["getListManage", "thanksMark"]);
  assert.equal(manifest.pipelines["Mutation.setGiftCredit"].at(-1), "creditWrite");
  assert.deepEqual(manifest.pipelines["Query.myList"], [
    "getListManage",
    "queryGifts",
    "queryClaims",
    "queryContributions",
    "queryPokes",
    "batchProfiles",
  ]);
  for (const name of ["thanksOpen", "thanksMark", "shapeThanks", "creditWrite"]) {
    assert.ok(manifest.datasources[name], name);
  }
});

test("every bundled resolver stays under the AppSync size limit and the pipeline stays thin", () => {
  const here = path.dirname(fileURLToPath(import.meta.url));
  execFileSync(process.execPath, [path.join(here, "../scripts/bundle-resolvers.mjs")], { stdio: "pipe" });
  const built = path.join(here, "../resolvers/built");
  const files = fs.readdirSync(built).filter((file) => file.endsWith(".js"));
  assert.ok(files.length > 0);
  for (const file of files) {
    const size = fs.readFileSync(path.join(built, file), "utf8").length;
    assert.ok(size <= 30720, file + " is " + size + " characters");
  }
  const pipelineFiles = files.filter((file) => file.startsWith("pipeline."));
  assert.ok(pipelineFiles.length > 0);
  for (const file of pipelineFiles) {
    const pipelineSize = fs.readFileSync(path.join(built, file), "utf8").length;
    assert.ok(pipelineSize <= 30720, file + " is " + pipelineSize + " characters");
    const pipeline = fs.readFileSync(path.join(built, file), "utf8");
    assert.equal(pipeline.includes("shapeThankYouList"), false);
  }
  const shapeThanks = fs.readFileSync(path.join(built, "shapeThanks.js"), "utf8");
  assert.equal(shapeThanks.includes("function shapeThankYouList"), true);
});

const amazonLegacy = {
  id: "az1",
  kind: "PRODUCT",
  title: "Kettle",
  url: "https://www.amazon.com/dp/B0KETTLE",
  amazon: true,
  imageUrl: "https://nicelist.co/gifts/abc",
  image: "https://m.media-amazon.com/images/I/kettle.jpg",
  price: 3500,
  quantity: 1,
};
const amazonOwnerPriced = { ...amazonLegacy, id: "az2", price: 2500, priceSource: "OWNER" };
const oakMug = {
  id: "oak1",
  kind: "PRODUCT",
  title: "Oak mug",
  url: "https://shop.example.com/oak-mug",
  imageUrl: "https://nicelist.co/gifts/mug",
  image: "https://cdn.example.com/mug.jpg",
  price: 1800,
  priceSource: "PAGE",
  quantity: 1,
};

test("validateGiftInput strips Amazon images and every Amazon price, even an owner-typed one", () => {
  const base = {
    kind: "PRODUCT",
    title: "Kettle",
    url: "https://www.amazon.com/dp/B0KETTLE12",
    price: 3500,
    imageUrl: "https://nicelist.co/gifts/abc",
    image: "https://m.media-amazon.com/images/I/kettle.jpg",
  };
  const scraped = validateGiftInput(base, { amazon: true }).value;
  assert.equal(scraped.price, null);
  assert.equal(scraped.priceSource, null);
  assert.equal(scraped.imageUrl, "");
  assert.equal(scraped.image, null);
  assert.equal(validateGiftInput({ ...base, priceSource: "PAGE" }, { amazon: true }).value.price, null);
  const typed = validateGiftInput({ ...base, priceSource: "OWNER" }, { amazon: true }).value;
  assert.equal(AMAZON_OWNER_PRICE_ALLOWED, false);
  assert.equal(typed.price, null);
  assert.equal(typed.priceSource, null);
  assert.equal(typed.imageUrl, "");
  assert.equal(typed.image, null);
  assert.equal(amazonProductUrl("https://amzn.to/abc"), null);
  assert.equal(validateGiftInput({ ...base, price: null, priceSource: "OWNER" }, { amazon: true }).value.priceSource, null);
});

test("validateGiftInput leaves a non-Amazon product alone and strips Amazon CDN images", () => {
  const plain = validateGiftInput({
    kind: "PRODUCT",
    title: "Oak mug",
    url: "https://shop.example.com/oak-mug",
    price: 1800,
    priceSource: "PAGE",
    imageUrl: "https://nicelist.co/gifts/mug",
    image: "https://cdn.example.com/mug.jpg",
  }).value;
  assert.equal(plain.price, 1800);
  assert.equal(plain.priceSource, "PAGE");
  assert.equal(plain.imageUrl, "https://nicelist.co/gifts/mug");
  assert.equal(plain.image, "https://cdn.example.com/mug.jpg");
  assert.equal(validateGiftInput({ kind: "PRODUCT", url: "https://shop.example.com/x", price: 100 }).value.priceSource, null);
  assert.equal(validateGiftInput({ kind: "PRODUCT", url: "https://shop.example.com/x", price: 100, priceSource: "BOGUS" }).value.priceSource, null);

  const cdn = validateGiftInput({
    kind: "PRODUCT",
    url: "https://shop.example.com/x",
    imageUrl: "https://m.media-amazon.com/images/I/x.jpg",
    image: "https://images-na.ssl-images-amazon.com/images/I/x.jpg",
    price: 100,
  }).value;
  assert.equal(cdn.imageUrl, "");
  assert.equal(cdn.image, null);
  assert.equal(cdn.price, 100);
});

test("Amazon gifts never expose page images or prices", () => {
  const views = [
    ownerGiftView(amazonLegacy, [], false),
    shopperGiftView(amazonLegacy, [], "sam", "nicelist-20", false),
    guestGiftView(amazonLegacy, [], "nicelist-20"),
  ];
  for (const view of views) {
    assert.equal(view.imageUrl, null);
    assert.equal(view.image, null);
    assert.equal(view.price, null);
    assert.equal(view.priceSource, null);
    assert.equal(view.title, "Kettle");
  }
  const ownerTyped = [
    ownerGiftView(amazonOwnerPriced, [], false),
    shopperGiftView(amazonOwnerPriced, [], "sam", "nicelist-20", false),
    guestGiftView(amazonOwnerPriced, [], "nicelist-20"),
  ];
  for (const view of ownerTyped) {
    assert.equal(view.imageUrl, null);
    assert.equal(view.image, null);
    assert.equal(view.price, null);
    assert.equal(view.priceSource, null);
  }
  const mug = ownerGiftView(oakMug, [], false);
  assert.equal(mug.imageUrl, "https://nicelist.co/gifts/mug");
  assert.equal(mug.image, "https://cdn.example.com/mug.jpg");
  assert.equal(mug.price, 1800);
  assert.equal(mug.priceSource, "PAGE");
});

test("a non-Amazon gift whose stored image is on an Amazon CDN hides that image", () => {
  const media = retailerMedia({ ...oakMug, imageUrl: "https://m.media-amazon.com/x.jpg" });
  assert.equal(media.imageUrl, null);
  assert.equal(media.image, "https://cdn.example.com/mug.jpg");
});

test("with the owner-price switch off every Amazon price is hidden", () => {
  assert.equal(displayPrice(amazonOwnerPriced, true), 2500);
  assert.equal(displayPrice(amazonOwnerPriced, false), null);
  assert.equal(retailerMedia(amazonOwnerPriced, false).priceSource, null);
  assert.equal(displayPrice(oakMug, false), 1800);
});

test("shopping totals, bands and idea context leave out hidden Amazon prices", () => {
  const rows = [
    { sk: "LIST", name: "Christmas 2026" },
    { sk: "PERSON#p1", personId: "p1", name: "Sam", personKind: "NAME" },
    { sk: "PLAN#2026#p1#az1", giftId: "az1", personId: "p1", kind: "PRODUCT", title: "Kettle", url: amazonLegacy.url, amazon: true, price: 3500, imageUrl: "https://nicelist.co/gifts/abc", image: amazonLegacy.image },
    { sk: "PLAN#2026#p1#az2", giftId: "az2", personId: "p1", kind: "PRODUCT", title: "Teapot", url: amazonLegacy.url, amazon: true, price: 2500, priceSource: "OWNER" },
    { sk: "PLAN#2026#p1#oak1", giftId: "oak1", personId: "p1", kind: "PRODUCT", title: "Oak mug", url: oakMug.url, price: 1800, imageUrl: oakMug.imageUrl },
  ];
  const shopping = shapeShopping(rows, [amazonLegacy, oakMug], 2026);
  assert.equal(shopping.totalCents, 1800 + 1800);
  const [kettle, teapot, mug] = shopping.plannedGifts;
  assert.equal(kettle.price, null);
  assert.equal(kettle.imageUrl, null);
  assert.equal(kettle.image, null);
  assert.equal(teapot.price, null);
  assert.equal(teapot.priceSource, null);
  assert.equal(mug.imageUrl, oakMug.imageUrl);
  assert.equal(mug.priceSource, null);

  const lastYear = shapeShopping(
    [
      { sk: "LIST#2026", name: "Christmas 2026" },
      { sk: "PLAN#2025#p1#az1", giftId: "az1", personId: "p1", kind: "PRODUCT", url: amazonLegacy.url, amazon: true, price: 3500, purchased: true },
      { sk: "PLAN#2025#p1#oak1", giftId: "oak1", personId: "p1", kind: "PRODUCT", url: oakMug.url, price: 1800, purchased: true },
    ],
    [],
    2026,
  );
  assert.equal(lastYear.lastYearTotalCents, 1800);
  assert.equal(lastYear.history.find((row) => row.id === "az1").price, null);

  const three = [amazonLegacy, { ...amazonLegacy, id: "az3" }, { ...amazonLegacy, id: "az4" }];
  assert.equal(isThin(three, "MID"), true);
  assert.equal(isThin([oakMug, { ...oakMug, id: "o2" }, { ...oakMug, id: "o3" }], "UNDER_25"), false);
  const context = ideaContext([amazonLegacy, amazonOwnerPriced, oakMug], "MID");
  assert.deepEqual(
    context.gifts.map((row) => row.price),
    [null, null, 1800],
  );
});

test("the owner picks a budget tier: explicit on Amazon gifts, derived from the price elsewhere", () => {
  const amazon = { kind: "PRODUCT", title: "Kettle", url: "https://www.amazon.com/dp/B0KETTLE12", price: 3500, priceSource: "OWNER" };
  assert.equal(validateGiftInput(amazon, { amazon: true }).value.priceBand, null);
  assert.equal(validateGiftInput({ ...amazon, priceBand: "OVER_75" }, { amazon: true }).value.priceBand, "OVER_75");
  assert.equal(validateGiftInput({ ...amazon, priceBand: "OVER_75" }, { amazon: true }).value.price, null);
  assert.equal(validateGiftInput({ ...amazon, priceBand: "" }, { amazon: true }).value.priceBand, null);
  assert.equal(validateGiftInput({ ...amazon, priceBand: "CHEAP" }, { amazon: true }).error, "Budget tier is invalid.");

  const mug = { kind: "PRODUCT", title: "Mug", url: SHOP_URL, price: 1800 };
  assert.equal(validateGiftInput(mug).value.priceBand, null);
  assert.equal(validateGiftInput({ ...mug, priceBand: "MID" }).value.priceBand, "MID");
  assert.equal(validateGiftInput({ kind: "CUSTOM", title: "Idea", priceBand: "UNDER_25" }).value.priceBand, "UNDER_25");
});

test("giftBand prefers the owner's tier, never reads an Amazon price, and falls back to the price band", () => {
  const amazon = { url: "https://www.amazon.com/dp/B0", amazon: true, price: 9000, priceSource: "OWNER" };
  assert.equal(giftBand(amazon), null);
  assert.equal(giftBand({ ...amazon, priceBand: "MID" }), "MID");
  assert.equal(giftBand({ url: SHOP_URL, price: 1800 }), bandOf(1800));
  assert.equal(giftBand({ url: SHOP_URL, price: 1800, priceBand: "OVER_75" }), "OVER_75");
  assert.equal(giftBand({ url: SHOP_URL, price: 1800, priceBand: "bogus" }), "UNDER_25");
  assert.equal(giftBand({ url: SHOP_URL }), null);
  assert.equal(ownerGiftView({ ...amazon, id: "a", kind: "PRODUCT", quantity: 1, priceBand: "MID" }, [], false).priceBand, "MID");
  assert.equal(ownerGiftView({ ...amazon, id: "a", kind: "PRODUCT", quantity: 1 }, [], false).price, null);
});

test("a tiered Amazon gift counts toward the band so the poke rules still work", () => {
  const tiered = (id) => ({ id, url: "https://www.amazon.com/dp/B0" + id, amazon: true, kind: "PRODUCT", priceBand: "MID" });
  assert.equal(isThin([tiered("a"), tiered("b")], "MID"), true);
  assert.equal(isThin([tiered("a"), tiered("b"), tiered("c")], "MID"), false);
  assert.equal(isThin([tiered("a"), tiered("b"), tiered("c")], "UNDER_25"), true);
});

test("guestShareState tells a missing list from one that needs sign-in", () => {
  assert.equal(guestShareState(null), "missing");
  assert.equal(guestShareState({ visibility: "PUBLIC" }), "open");
  assert.equal(guestShareState({ visibility: "FRIENDS" }), "signIn");
  assert.equal(guestShareState({ visibility: "PRIVATE" }), "signIn");
});

test("guest share resolvers flag a missing token and raise the standard not-found", () => {
  const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "resolver-src");
  const byToken = fs.readFileSync(path.join(dir, "queryByToken.js"), "utf8");
  const pipeline = fs.readFileSync(path.join(dir, "pipeline.js"), "utf8");
  assert.match(byToken, /if \(ctx\.error\) util\.error/);
  assert.match(byToken, /ctx\.stash\.guestMissing = true/);
  const guestShape = fs.readFileSync(path.join(dir, "..", "domain", "rules.mjs"), "utf8");
  assert.match(guestShape, /if \(stash\.guestMissing\) util\.error\("This list wasn't found\."\)/);
});

function savedGift(input, options) {
  if (options && options.keepUrl) return validateGiftInput(input, options);
  const raw = input && input.url ? String(input.url).trim() : "";
  if (raw && !parseGiftUrl(raw)) return { error: "Link is invalid." };
  if (raw && isAmazonUrl(raw)) {
    const canonical = amazonProductUrl(raw);
    if (!canonical) {
      return {
        error: isAmazonShortUrl(raw)
          ? "Paste the Amazon product page link, not a short link."
          : "Paste the Amazon product page link, not a search or storefront link.",
      };
    }
    return validateGiftInput({ ...input, url: canonical }, { amazon: true });
  }
  return validateGiftInput(input, options);
}

test("validateGiftInput stores a canonical Amazon product URL with no query string", () => {
  const pasted = savedGift({
    kind: "PRODUCT",
    url: "https://amazon.com/dp/B00TEST123?tag=foo-20&ascsubtag=bar",
  }).value;
  assert.equal(pasted.url, "https://amazon.com/dp/B00TEST123");

  const messy = savedGift({
    kind: "PRODUCT",
    url: "https://www.amazon.com/Some-Product-Name/dp/B0KETTLE12/ref=sr_1_1?keywords=kettle&qid=1&sr=8-1&tag=foo-20&ascsubtag=bar&linkCode=ll1&linkId=abc&psc=1&th=1&smid=A1&pd_rd_w=x&pf_rd_p=y&_encoding=UTF8&creative=z&camp=1789&ref_=xx#frag",
  }).value;
  assert.equal(messy.url, "https://www.amazon.com/dp/B0KETTLE12");

  const uk = savedGift({
    kind: "PRODUCT",
    url: "https://www.amazon.co.uk/gp/product/B0KETTLE12?tag=other-21&psc=1",
  }).value;
  assert.equal(uk.url, "https://www.amazon.co.uk/dp/B0KETTLE12");

  const mobile = savedGift({
    kind: "EXPERIENCE",
    title: "Tickets",
    timingPhrase: "ANYTIME",
    url: "https://smile.amazon.com/gp/aw/d/B0KETTLE12?tag=foo-20",
  }).value;
  assert.equal(mobile.url, "https://smile.amazon.com/dp/B0KETTLE12");

  const phone = savedGift({
    kind: "PRODUCT",
    url: "https://m.amazon.com/dp/B00TEST123?asc_source=x",
  }).value;
  assert.equal(phone.url, "https://m.amazon.com/dp/B00TEST123");
});

test("validateGiftInput rejects an unresolved Amazon short link and leaves other shops alone", () => {
  assert.equal(
    savedGift({ kind: "PRODUCT", url: "https://amzn.to/3abcXYZ?tag=foo-20&ascsubtag=bar" }).error,
    "Paste the Amazon product page link, not a short link.",
  );
  assert.equal(
    savedGift({ kind: "PRODUCT", url: "https://a.co/d/abc123" }).error,
    "Paste the Amazon product page link, not a short link.",
  );

  const shop = validateGiftInput({
    kind: "PRODUCT",
    url: "https://shop.example.com/mug?tag=keep&psc=1&keywords=wool",
  }).value;
  assert.equal(shop.url, "https://shop.example.com/mug?tag=keep&psc=1&keywords=wool");
});

test("clickthrough adds only Nicelist's tag, even if a stored Amazon URL still has a third-party tag", () => {
  const dirty = {
    ...gift,
    url: "https://www.amazon.com/dp/B00TEST123?tag=foo-20&ascsubtag=bar",
  };
  const shopper = shopperGiftView(dirty, claims, "sam", "nicelist-20", false);
  assert.equal(shopper.url, "https://www.amazon.com/dp/B00TEST123?tag=nicelist-20&ascsubtag=c1");
  assert.equal(shopper.url.includes("foo-20"), false);
  assert.equal(shopper.url.includes("ascsubtag=bar"), false);

  const guest = guestGiftView(dirty, claims, "nicelist-20");
  assert.equal(guest.url, "https://www.amazon.com/dp/B00TEST123?tag=nicelist-20");
  assert.equal(guest.url.includes("foo-20"), false);

  const owner = ownerGiftView(dirty, claims, false);
  assert.equal(owner.url, "https://www.amazon.com/dp/B00TEST123");
  assert.equal(owner.url.includes("tag="), false);

  const planned = shapeShopping(
    [
      { sk: "LIST", name: "Christmas 2026" },
      { sk: "PERSON#p1", personId: "p1", name: "Sam", personKind: "NAME" },
      {
        sk: "PLAN#2026#p1#az1",
        giftId: "az1",
        personId: "p1",
        kind: "PRODUCT",
        title: "Kettle",
        url: "https://www.amazon.com/dp/B00TEST123?tag=foo-20&ascsubtag=bar",
      },
    ],
    [],
    2026,
  );
  assert.equal(planned.plannedGifts[0].url, "https://www.amazon.com/dp/B00TEST123");

  assert.equal(
    appendAssociate("https://www.amazon.com/dp/B00TEST123?tag=foo-20&ascsubtag=bar", "nicelist-20", null),
    "https://www.amazon.com/dp/B00TEST123?tag=nicelist-20",
  );
  assert.equal(
    appendAssociate("https://www.amazon.com/dp/B00TEST123?tag=foo-20", "", null),
    "https://www.amazon.com/dp/B00TEST123",
  );
  assert.equal(cleanStoredUrl("https://www.amazon.com/s?k=kettle&tag=foo-20"), "https://www.amazon.com/s");
  assert.equal(canonicalAmazonUrl("https://shop.example.com/x?tag=foo-20"), null);
  assert.equal(clientGiftUrl("https://shop.example.com/x?tag=foo-20"), "https://shop.example.com/x?tag=foo-20");
});

test("QA URL bypasses are rejected or canonicalized", () => {
  const reject = (url) => savedGift({ kind: "PRODUCT", url }).error;
  assert.equal(reject("https://www.amazon.com/dp/B00TEST123?%74ag=foo-20"), null);
  assert.equal(
    savedGift({ kind: "PRODUCT", url: "https://www.amazon.com/dp/B00TEST123?%74ag=foo-20" }).value.url,
    "https://www.amazon.com/dp/B00TEST123",
  );
  assert.equal(
    savedGift({ kind: "PRODUCT", url: "https://www.amazon.com/dp/B00TEST123?asc_source=x&asc_campaign=y" }).value.url,
    "https://www.amazon.com/dp/B00TEST123",
  );
  assert.equal(reject("https://www.amazon.com/sspa/click?url=https://www.amazon.com/dp/B00TEST123"), "Paste the Amazon product page link, not a search or storefront link.");
  assert.equal(reject("https://www.amazon.com/s?k=kettle"), "Paste the Amazon product page link, not a search or storefront link.");
  assert.equal(reject("https://www.amazon.com/hz/wishlist/ls/ABC"), "Paste the Amazon product page link, not a search or storefront link.");
  assert.equal(reject("https:/www.amazon.com/dp/B00TEST123"), "Link is invalid.");
  assert.equal(reject("https:///dp/B00TEST123"), "Link is invalid.");
  assert.equal(reject("https://www.amazon.com\\dp\\B00TEST123"), "Link is invalid.");
  assert.equal(reject("https://www.ａｍａｚｏｎ.com/dp/B00TEST123"), "Link is invalid.");
  assert.equal(reject("https://www.amazon.com\u00ad/dp/B00TEST123"), "Link is invalid.");
  assert.equal(reject("javascript:alert(1)"), "Link is invalid.");
  assert.equal(reject("data:text/html,hi"), "Link is invalid.");
  assert.equal(reject("file:///etc/passwd"), "Link is invalid.");
  assert.equal(reject("ftp://shop.example.com/mug"), "Link is invalid.");
  assert.equal(reject("https://www.amazon.com:8443/dp/B00TEST123"), "Link is invalid.");
  assert.equal(isAmazonProduct("https://evil.com/?u=https://www.amazon.com/dp/B00TEST123"), false);
  assert.equal(isAmazonProduct("https://www.amazon.com/dp/B00TEST123"), true);
  assert.equal(isAmazonProduct("https://m.amazon.com/dp/B00TEST123"), true);
  assert.equal(isAmazonProduct("https://smile.amazon.com/dp/B00TEST123"), true);
  assert.equal(cleanStoredUrl("https://amazon.xyz/dp/B00TEST123?tag=foo-20"), "https://amazon.xyz/dp/B00TEST123?tag=foo-20");
  assert.equal(cleanStoredUrl("https://shop.amazon.attacker/dp/B00TEST123?tag=foo-20"), "https://shop.amazon.attacker/dp/B00TEST123?tag=foo-20");
  assert.equal(cleanStoredUrl("https://amazon.co.evil/dp/B00TEST123?tag=foo-20"), "https://amazon.co.evil/dp/B00TEST123?tag=foo-20");
  assert.equal(cleanStoredUrl("https://amazon.com.evil.net/dp/B00TEST123?tag=foo-20"), "https://amazon.com.evil.net/dp/B00TEST123?tag=foo-20");
  assert.equal(appendAssociate("https://amazon.xyz/dp/B00TEST123?tag=foo-20", "nicelist-20", null), "https://amazon.xyz/dp/B00TEST123?tag=foo-20");
  assert.equal(appendAssociate("https://amazon.com.evil.net/dp/B00TEST123", "nicelist-20", null), "https://amazon.com.evil.net/dp/B00TEST123");
  assert.equal(retailerMedia({ url: "https://shop.example.com/mug", imageUrl: "https://media-amazon.com.evil.net/x.jpg" }).imageUrl, "https://media-amazon.com.evil.net/x.jpg");
});

test("read path serves null unless the stored URL passes giftUrlOk", () => {
  const blocked = [
    "https:/www.amazon.com/dp/B00TEST123",
    "https:///dp/B00TEST123",
    "https:\\www.amazon.com/dp/B00TEST123",
    "https://www.amazon.com\\dp\\B00TEST123",
    "https://www.ａｍａｚｏｎ.com/dp/B00TEST123",
    "https://www.amazon.com\u00ad/dp/B00TEST123",
    "https://www.amazon.com./dp/B000000000?tag=foo-20",
    "javascript:alert(1)",
    "data:text/html,hi",
    "file:///etc/passwd",
    "ftp://shop.example.com/mug",
  ];
  for (const url of blocked) {
    assert.equal(giftUrlOk(url), false, url);
    assert.equal(cleanStoredUrl(url), null, url);
    assert.equal(ownerGiftView({ ...gift, url }, [], false).url, null, url);
    assert.equal(shopperGiftView({ ...gift, url }, claims, "sam", "nicelist-20", false).url, null, url);
  }
  for (const url of ["https://amzn.to/3abcXYZ", "https://a.co/d/abc123"]) {
    assert.equal(giftUrlOk(url), true, url);
    assert.equal(cleanStoredUrl(url), null, url);
    assert.equal(ownerGiftView({ ...gift, url }, [], false).url, null, url);
  }
  assert.equal(giftUrlOk("https://www.amazon.com./dp/B000000000?tag=foo-20"), false);
  assert.equal(cleanStoredUrl("https://www.amazon.com./dp/B000000000?tag=foo-20"), null);
  const kept = ownerGiftView({ ...gift, title: "Old kettle", url: "javascript:alert(1)" }, [], false);
  assert.equal(kept.title, "Old kettle");
  assert.equal(kept.url, null);
  const planned = shapeShopping(
    [
      { sk: "LIST", name: "Christmas 2026" },
      { sk: "PERSON#p1", personId: "p1", name: "Sam", personKind: "NAME" },
      { sk: "PLAN#2026#p1#bad1", giftId: "bad1", personId: "p1", kind: "PRODUCT", title: "Kettle", url: "https://amzn.to/3abcXYZ" },
    ],
    [],
    2026,
  );
  assert.equal(planned.plannedGifts[0].title, "Kettle");
  assert.equal(planned.plannedGifts[0].url, null);
});

test("giftUrlOk, storedHost, isAmazonStoredHost, and clickthrough accept mixed-case scheme and host", () => {
  const mixed = "HTTPS://WWW.Amazon.com/dp/B00TEST123?tag=foo-20";
  assert.equal(giftUrlOk(mixed), true);
  assert.equal(giftUrlOk("HTTP://Shop.Example.COM/mug"), true);
  assert.equal(storedHost(mixed), "www.amazon.com");
  assert.equal(isAmazonStoredHost("WWW.Amazon.com"), true);
  assert.equal(isAmazonStoredHost("Shop.Example.COM"), false);
  assert.equal(cleanStoredUrl(mixed), "https://www.amazon.com/dp/B00TEST123");
  assert.equal(cleanStoredUrl("HTTPS://Shop.Example.COM/mug?tag=keep"), "https://shop.example.com/mug?tag=keep");
  assert.equal(ownerGiftView({ ...gift, url: mixed }, [], false).url, "https://www.amazon.com/dp/B00TEST123");
  assert.equal(
    appendAssociate(mixed, "nicelist-20", null),
    "https://www.amazon.com/dp/B00TEST123?tag=nicelist-20",
  );
  assert.equal(
    shopperGiftView({ ...gift, url: mixed }, claims, "sam", "nicelist-20", false).url,
    "https://www.amazon.com/dp/B00TEST123?tag=nicelist-20&ascsubtag=c1",
  );
});

test("planned-gift mutation responses clean the stored URL", () => {
  const source = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "resolver-src", "shoppingWrite.js"), "utf8");
  assert.match(source, /plan\.url = cleanStoredUrl\(plan\.url\)/);
});

test("an unchanged stored URL skips validation, and a different edit URL is fully checked", () => {
  const legacy = "https://amzn.to/3abcXYZ";
  assert.equal(validateGiftInput({ kind: "PRODUCT", url: legacy }, { keepUrl: true }).error, null);
  assert.equal(validateGiftInput({ kind: "PRODUCT", url: legacy }, { keepUrl: true }).value.url, legacy);
  assert.equal(
    validateGiftInput({ kind: "PRODUCT", url: "javascript:alert(1)" }).error,
    "Link is invalid.",
  );
  const update = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "resolver-src", "updateGiftItem.js"), "utf8");
  assert.match(update, /incomingUrl === current\.url/);
  assert.equal(update.includes("skipUrl"), false);
  assert.equal(update.includes("args.keepUrl"), false);
});

test("giftSaveInput keeps every field and only overrides the URL when a short link was resolved", () => {
  const input = { kind: "PRODUCT", title: "Kettle", url: "https://amzn.to/3abcXYZ", notes: "navy", quantity: 2, priceBand: "MID" };
  assert.deepEqual(giftSaveInput(input, null), { ...input });
  assert.deepEqual(giftSaveInput(input, "https://www.amazon.com/dp/B00TEST123"), {
    ...input,
    url: "https://www.amazon.com/dp/B00TEST123",
  });
});

test("every gift URL write goes through validateGiftInput", () => {
  const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "resolver-src");
  for (const file of ["putGift.js", "updateGiftItem.js", "shoppingWrite.js"]) {
    const source = fs.readFileSync(path.join(dir, file), "utf8");
    assert.match(source, /validateGiftInput\(/, file);
    assert.match(source, /giftSaveInput\(/, file);
    assert.match(source, /ctx\.stash\.resolvedUrl/, file);
  }
});

test("gift writes resolve Amazon short links through the product Lambda before saving", () => {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const manifest = JSON.parse(fs.readFileSync(path.join(here, "../resolver-src/manifest.json"), "utf8"));
  assert.equal(manifest.datasources.resolveAmazonUrl, "product");
  for (const field of ["Mutation.addGift", "Mutation.updateGift", "Mutation.addPlannedGift", "Mutation.updatePlannedGift"]) {
    const steps = manifest.pipelines[field];
    assert.ok(steps.includes("resolveAmazonUrl"), field);
    assert.ok(steps.indexOf("resolveAmazonUrl") < steps.findIndex((step) => step === "putGift" || step === "updateGiftItem" || step === "shoppingWrite"), field);
  }
  assert.ok(manifest.pipelines["Mutation.updateGift"].indexOf("queryGifts") < manifest.pipelines["Mutation.updateGift"].indexOf("resolveAmazonUrl"));
  assert.equal(JSON.stringify(manifest).includes("canonicalGiftUrls"), false);
  assert.deepEqual(manifest.pipelines["Mutation.setPurchased"], [
    "getProfile",
    "putProfileIfMissing",
    "getListOpen",
    "queryFriendIds",
    "queryGifts",
    "queryClaims",
    "claimUpdate",
    "recordGiven",
    "queueDigest",
    "invokeNotify",
  ]);
  const resolver = fs.readFileSync(path.join(here, "../resolver-src/resolveAmazonUrl.js"), "utf8");
  assert.match(resolver, /resolveGift/);
  assert.match(resolver, /giftUrlOk/);
  assert.match(resolver, /resolveShort/);
  assert.match(resolver, /keepUrl: keepUrl/);
  const builtDir = path.join(here, "../resolvers/built");
  for (const file of fs.readdirSync(builtDir).filter((name) => name.startsWith("pipeline."))) {
    const built = fs.readFileSync(path.join(builtDir, file), "utf8");
    assert.equal(built.includes("function amazonProductUrl"), false, file);
    assert.equal(built.includes("function parseGiftUrl"), false, file);
  }
});

test("profileView maps a stored profile onto the GraphQL Profile shape", () => {
  assert.deepEqual(
    profileView(
      { displayName: "Ada Lovelace", email: "ada@example.com", avatarId: "fox" },
      "ada",
      "ada@example.com",
      "Ada",
    ),
    { id: "ada", displayName: "Ada Lovelace", email: "ada@example.com", avatarId: "fox" },
  );
});
