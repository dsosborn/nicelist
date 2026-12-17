import assert from "node:assert/strict";
import test from "node:test";
import {
  bucketName,
  copiedAttributesOf,
  imageKeyOf,
  invalidationBatches,
  parseArgs,
  planCleanup,
  removeUpdate,
  summarize,
} from "./amazon-cleanup.mjs";

const s = (value) => ({ S: value });
const n = (value) => ({ N: String(value) });
const BASE = "https://nicelist.co";

const kettle = {
  listId: s("list-1"),
  sk: s("2026-11-01#g1"),
  id: s("g1"),
  url: s("https://www.amazon.com/dp/B0KETTLE"),
  imageUrl: s(`${BASE}/gifts/aaaa-1111`),
  image: s("https://m.media-amazon.com/images/I/kettle.jpg"),
  price: n(3500),
};
const ownerPriced = {
  listId: s("list-1"),
  sk: s("2026-11-02#g2"),
  id: s("g2"),
  url: s("https://amzn.to/abc"),
  imageUrl: s(`${BASE}/gifts/bbbb-2222`),
  price: n(2500),
  priceSource: s("OWNER"),
};
const noPrice = {
  listId: s("list-1"),
  sk: s("2026-11-04#g4"),
  id: s("g4"),
  url: s("https://www.amazon.com/dp/B0TEAPOT"),
  priceBand: s("MID"),
};
const oak = {
  listId: s("list-1"),
  sk: s("2026-11-03#g3"),
  id: s("g3"),
  url: s("https://shop.example.com/oak-mug"),
  imageUrl: s(`${BASE}/gifts/cccc-3333`),
  price: n(1800),
};

test("options need an explicit nicelist prefix and default the image base from it", () => {
  assert.throws(() => parseArgs([]), /--prefix/);
  assert.throws(() => parseArgs(["--prefix", "other"]), /--prefix/);
  assert.throws(() => parseArgs(["--prefix", "nicelist", "--nope"]), /Unknown option/);
  const dry = parseArgs(["--prefix", "nicelist-dev"]);
  assert.equal(dry.apply, false);
  assert.equal(dry.imageBase, "");
  const prod = parseArgs(["--prefix", "nicelist", "--apply", "--distribution-id", "E1"]);
  assert.equal(prod.apply, true);
  assert.equal(prod.imageBase, "https://nicelist.co");
  assert.equal(prod.distributionId, "E1");
  assert.equal(bucketName("nicelist-dev"), "nicelist-dev-gift-images");
});

test("only Amazon rows lose copied attributes, and that includes an owner-typed price", () => {
  assert.deepEqual(copiedAttributesOf(kettle), ["imageUrl", "image", "price"]);
  assert.deepEqual(copiedAttributesOf(ownerPriced), ["imageUrl", "price", "priceSource"]);
  assert.deepEqual(copiedAttributesOf(oak), []);
  assert.deepEqual(copiedAttributesOf({ url: s("https://www.amazon.com/dp/B0"), title: s("No media") }), []);
});

test("image keys come only from the gift image host", () => {
  assert.equal(imageKeyOf(`${BASE}/gifts/abc-123`, BASE), "gifts/abc-123");
  assert.equal(imageKeyOf(`${BASE}/gifts/abc-123.jpg`, BASE), "gifts/abc-123.jpg");
  assert.equal(imageKeyOf(`${BASE}/gifts/abc-123.png`, BASE), "gifts/abc-123.png");
  assert.equal(imageKeyOf(`${BASE}/gifts/abc-123.svg`, BASE), null);
  assert.equal(imageKeyOf(`${BASE}/gifts/abc-123.jpg.png`, BASE), null);
  assert.equal(imageKeyOf("https://elsewhere.example/gifts/abc", BASE), null);
  assert.equal(imageKeyOf(`${BASE}/gifts/../secret`, BASE), null);
  assert.equal(imageKeyOf(`${BASE}/gifts/abc`, ""), null);
});

test("removeUpdate builds a conditional REMOVE so a missing row is never created", () => {
  const update = removeUpdate("nicelist-gifts", "listId", kettle, ["imageUrl", "price"]);
  assert.equal(update.expression, "REMOVE #a0, #a1");
  assert.deepEqual(update.names, { "#a0": "imageUrl", "#a1": "price" });
  assert.deepEqual(update.key, { listId: s("list-1"), sk: s("2026-11-01#g1") });
  assert.equal(update.condition, "attribute_exists(listId)");
});

test("planCleanup cleans gifts, plans, given and again rows, inbox rows and stored images", () => {
  const plan = planCleanup({
    prefix: "nicelist",
    imageBase: BASE,
    gifts: [kettle, ownerPriced, noPrice, oak],
    shopping: [
      {
        shopperId: s("sam"),
        sk: s("PLAN#2026#p1#plan-1"),
        giftId: s("plan-1"),
        url: s("https://www.amazon.co.uk/dp/B0"),
        imageUrl: s(`${BASE}/gifts/dddd-4444`),
        price: n(900),
      },
      { shopperId: s("sam"), sk: s("PLAN#2026#p1#plan-2"), giftId: s("plan-2"), url: s("https://shop.example.com/x"), price: n(500) },
      { shopperId: s("sam"), sk: s("GIVEN#2026#p1#g1#1"), claimId: s("g1#1"), price: n(3500) },
      { shopperId: s("sam"), sk: s("AGAIN#2026#g1#1"), claimId: s("g1#1"), price: n(3500) },
      { shopperId: s("sam"), sk: s("GIVEN#2026#p1#g2#1"), claimId: s("g2#1"), price: n(2500) },
      { shopperId: s("sam"), sk: s("GIVEN#2026#p1#g4#1"), claimId: s("g4#1"), price: n(2000) },
      { shopperId: s("sam"), sk: s("GIVEN#2026#p1#g3#1"), claimId: s("g3#1"), price: n(1800) },
      { shopperId: s("sam"), sk: s("GIVEN#2026#p1#g10#1"), claimId: s("g10#1"), price: n(100) },
    ],
    ratings: [
      { recipientId: s("kid"), sk: s("INBOX#plan-1"), price: n(900) },
      { recipientId: s("kid"), sk: s("INBOX#plan-2"), price: n(500) },
      { recipientId: s("kid"), sk: s("RATE#g1"), price: n(1) },
    ],
  });
  assert.deepEqual(summarize(plan), { gifts: 2, shopping: 5, ratings: 1, images: 3 });
  assert.equal(plan.updates.gifts[0].table, "nicelist-gifts");
  assert.equal(plan.updates.gifts[0].expression, "REMOVE #a0, #a1, #a2");
  assert.equal(plan.updates.gifts[1].expression, "REMOVE #a0, #a1, #a2");
  assert.deepEqual(
    plan.updates.shopping.map((update) => [update.key.sk.S, update.names["#a0"], update.expression]),
    [
      ["PLAN#2026#p1#plan-1", "imageUrl", "REMOVE #a0, #a1"],
      ["GIVEN#2026#p1#g1#1", "price", "REMOVE #a0"],
      ["AGAIN#2026#g1#1", "price", "REMOVE #a0"],
      ["GIVEN#2026#p1#g2#1", "price", "REMOVE #a0"],
      ["GIVEN#2026#p1#g4#1", "price", "REMOVE #a0"],
    ],
  );
  assert.equal(plan.updates.ratings[0].key.sk.S, "INBOX#plan-1");
  assert.deepEqual(plan.imageKeys.sort(), ["gifts/aaaa-1111", "gifts/bbbb-2222", "gifts/dddd-4444"]);
});

test("an image still used by a kept row is not deleted", () => {
  const plan = planCleanup({
    prefix: "nicelist",
    imageBase: BASE,
    gifts: [kettle, { ...oak, imageUrl: kettle.imageUrl }],
    shopping: [],
    ratings: [],
  });
  assert.deepEqual(plan.imageKeys, []);
});

test("invalidations are batched", () => {
  const keys = Array.from({ length: 2001 }, (_, i) => `gifts/${i}`);
  const batches = invalidationBatches(keys);
  assert.deepEqual(batches.map((batch) => batch.length), [1000, 1000, 1]);
  assert.equal(batches[0][0], "/gifts/0");
  assert.deepEqual(invalidationBatches([]), []);
});
