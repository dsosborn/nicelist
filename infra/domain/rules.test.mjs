import assert from "node:assert/strict";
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
  deleteWindows,
  displayPrice,
  giftBand,
  guestGiftView,
  ideaContext,
  isThin,
  openListError,
  ownerGiftView,
  ownerSeesClaims,
  pickPoke,
  pickReserve,
  ratingDelta,
  ratingLine,
  retailerMedia,
  seasonLockError,
  shapeFriends,
  shapeGuestList,
  shapeMyList,
  shapeReceived,
  shapeShopperList,
  shapeShopping,
  shopperGiftView,
  validateAvatarId,
  validateGiftInput,
  visiblePokes,
} from "./rules.mjs";

const SHOP_URL = "https://shop.example.com/p/1";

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

test("owner payload after reveal shows purchased quantities without buyer names", () => {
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
  assert.equal(Object.hasOwn(purchased.slots[0], "shopperName"), false);
  assert.equal(JSON.stringify(purchased).includes("Sam"), false);
  const list = shapeMyList(revealed, [gift], claims, "ada");
  assert.equal(JSON.stringify(list).includes("Sam"), false);
  assert.equal(list.gifts[0].slots[0].status, "OPEN");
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
    { ...gift, id: "a", url: SHOP_URL, price: 1000 },
    { ...gift, id: "b", url: SHOP_URL, price: 1500 },
    { ...gift, id: "c", url: SHOP_URL, price: 2000 },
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
    { ...gift, id: "a", url: SHOP_URL, price: 1000 },
    { ...gift, id: "b", url: SHOP_URL, price: 1500 },
    { ...gift, id: "c", url: SHOP_URL, price: 2000 },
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

const amazonLegacy = {
  id: "az1",
  kind: "PRODUCT",
  title: "Kettle",
  url: "https://www.amazon.com/dp/B0KETTLE",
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
    url: "https://www.amazon.com/dp/B0KETTLE",
    price: 3500,
    imageUrl: "https://nicelist.co/gifts/abc",
    image: "https://m.media-amazon.com/images/I/kettle.jpg",
  };
  const scraped = validateGiftInput(base).value;
  assert.equal(scraped.price, null);
  assert.equal(scraped.priceSource, null);
  assert.equal(scraped.imageUrl, "");
  assert.equal(scraped.image, null);
  assert.equal(validateGiftInput({ ...base, priceSource: "PAGE" }).value.price, null);
  const typed = validateGiftInput({ ...base, priceSource: "OWNER" }).value;
  assert.equal(AMAZON_OWNER_PRICE_ALLOWED, false);
  assert.equal(typed.price, null);
  assert.equal(typed.priceSource, null);
  assert.equal(typed.imageUrl, "");
  assert.equal(typed.image, null);
  assert.equal(validateGiftInput({ ...base, url: "https://amzn.to/abc", priceSource: "OWNER" }).value.image, null);
  assert.equal(validateGiftInput({ ...base, price: null, priceSource: "OWNER" }).value.priceSource, null);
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
    { sk: "PLAN#2026#p1#az1", giftId: "az1", personId: "p1", kind: "PRODUCT", title: "Kettle", url: amazonLegacy.url, price: 3500, imageUrl: "https://nicelist.co/gifts/abc", image: amazonLegacy.image },
    { sk: "PLAN#2026#p1#az2", giftId: "az2", personId: "p1", kind: "PRODUCT", title: "Teapot", url: amazonLegacy.url, price: 2500, priceSource: "OWNER" },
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
      { sk: "PLAN#2025#p1#az1", giftId: "az1", personId: "p1", kind: "PRODUCT", url: amazonLegacy.url, price: 3500, purchased: true },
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
  const amazon = { kind: "PRODUCT", title: "Kettle", url: "https://www.amazon.com/dp/B0KETTLE", price: 3500, priceSource: "OWNER" };
  assert.equal(validateGiftInput(amazon).value.priceBand, null);
  assert.equal(validateGiftInput({ ...amazon, priceBand: "OVER_75" }).value.priceBand, "OVER_75");
  assert.equal(validateGiftInput({ ...amazon, priceBand: "OVER_75" }).value.price, null);
  assert.equal(validateGiftInput({ ...amazon, priceBand: "" }).value.priceBand, null);
  assert.equal(validateGiftInput({ ...amazon, priceBand: "CHEAP" }).error, "Budget tier is invalid.");

  const mug = { kind: "PRODUCT", title: "Mug", url: SHOP_URL, price: 1800 };
  assert.equal(validateGiftInput(mug).value.priceBand, null);
  assert.equal(validateGiftInput({ ...mug, priceBand: "MID" }).value.priceBand, "MID");
  assert.equal(validateGiftInput({ kind: "CUSTOM", title: "Idea", priceBand: "UNDER_25" }).value.priceBand, "UNDER_25");
});

test("giftBand prefers the owner's tier, never reads an Amazon price, and falls back to the price band", () => {
  const amazon = { url: "https://www.amazon.com/dp/B0", price: 9000, priceSource: "OWNER" };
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
  const tiered = (id) => ({ id, url: "https://www.amazon.com/dp/B0" + id, kind: "PRODUCT", priceBand: "MID" });
  assert.equal(isThin([tiered("a"), tiered("b")], "MID"), true);
  assert.equal(isThin([tiered("a"), tiered("b"), tiered("c")], "MID"), false);
  assert.equal(isThin([tiered("a"), tiered("b"), tiered("c")], "UNDER_25"), true);
});
