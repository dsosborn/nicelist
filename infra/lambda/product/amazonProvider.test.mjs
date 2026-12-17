import assert from "node:assert/strict";
import test from "node:test";
import {
  AMAZON_CACHE_MAX_AGE_MS,
  AMAZON_CREATORS_API_ENABLED,
  amazonPriceNeedsAsOf,
  freshAmazonProduct,
  lookupAmazonProduct,
} from "./amazonProvider.mjs";

const HOUR = 60 * 60 * 1000;
const NOW = Date.parse("2026-12-17T12:00:00.000Z");
const ago = (ms) => new Date(NOW - ms).toISOString();
const ahead = (ms) => new Date(NOW + ms).toISOString();
const product = (over = {}) => ({
  price: 2599,
  priceAsOf: ago(10 * 60 * 1000),
  imageUrl: "https://m.media-amazon.com/images/I/kettle.jpg",
  imageExpiresAt: ahead(6 * HOUR),
  fetchedAt: ago(10 * 60 * 1000),
  ...over,
});
const nothing = { price: null, priceAsOf: null, imageUrl: null, imageExpiresAt: null };

test("the Creators API is off and a lookup returns nothing without calling the client", async () => {
  assert.equal(AMAZON_CREATORS_API_ENABLED, false);
  let called = false;
  const fetchProduct = async () => {
    called = true;
    return product();
  };
  assert.deepEqual(await lookupAmazonProduct("https://www.amazon.com/dp/B0", { fetchProduct }), nothing);
  assert.equal(called, false);
  assert.deepEqual(await lookupAmazonProduct("https://www.amazon.com/dp/B0"), nothing);
});

test("an enabled lookup passes fresh data through", async () => {
  const fetchProduct = async (url) => (url === "https://www.amazon.com/dp/B0" ? product() : null);
  const found = await lookupAmazonProduct("https://www.amazon.com/dp/B0", { enabled: true, fetchProduct, now: NOW });
  assert.equal(found.price, 2599);
  assert.equal(found.priceAsOf, ago(10 * 60 * 1000));
  assert.equal(found.imageUrl, "https://m.media-amazon.com/images/I/kettle.jpg");
  assert.equal(found.imageExpiresAt, ahead(6 * HOUR));
  const missing = await lookupAmazonProduct("https://www.amazon.com/dp/B1", { enabled: true, fetchProduct, now: NOW });
  assert.deepEqual(missing, nothing);
});

test("data cached for more than 24 hours is dropped", () => {
  assert.deepEqual(freshAmazonProduct(product({ fetchedAt: ago(AMAZON_CACHE_MAX_AGE_MS + 1) }), NOW), nothing);
  assert.equal(freshAmazonProduct(product({ fetchedAt: ago(AMAZON_CACHE_MAX_AGE_MS - HOUR) }), NOW).price, 2599);
  assert.deepEqual(freshAmazonProduct(product({ fetchedAt: "not a date" }), NOW), nothing);
  assert.deepEqual(freshAmazonProduct(null, NOW), nothing);
});

test("an expired image goes back to the placeholder and a long expiry is cut to 24 hours from the fetch", () => {
  const expired = freshAmazonProduct(product({ imageExpiresAt: ago(1) }), NOW);
  assert.equal(expired.imageUrl, null);
  assert.equal(expired.imageExpiresAt, null);
  assert.equal(expired.price, 2599);
  const fetchedAt = ago(2 * HOUR);
  const long = freshAmazonProduct(product({ fetchedAt, imageExpiresAt: ahead(72 * HOUR) }), NOW);
  assert.equal(long.imageExpiresAt, new Date(Date.parse(fetchedAt) + AMAZON_CACHE_MAX_AGE_MS).toISOString());
  assert.equal(freshAmazonProduct(product({ imageExpiresAt: undefined }), NOW).imageUrl, null);
  assert.equal(freshAmazonProduct(product({ imageUrl: "" }), NOW).imageUrl, null);
});

test("a price needs a priceAsOf time to be kept", () => {
  assert.equal(freshAmazonProduct(product({ priceAsOf: undefined }), NOW).price, null);
  assert.equal(freshAmazonProduct(product({ price: null }), NOW).priceAsOf, null);
  assert.equal(freshAmazonProduct(product({ price: "25" }), NOW).price, null);
});

test("a price shows its time once it is more than an hour old or refreshed less often than hourly", () => {
  assert.equal(amazonPriceNeedsAsOf(ago(59 * 60 * 1000), 0, NOW), false);
  assert.equal(amazonPriceNeedsAsOf(ago(HOUR), 0, NOW), false);
  assert.equal(amazonPriceNeedsAsOf(ago(HOUR + 1), 0, NOW), true);
  assert.equal(amazonPriceNeedsAsOf(ago(1000), HOUR, NOW), false);
  assert.equal(amazonPriceNeedsAsOf(ago(1000), HOUR + 1, NOW), true);
  assert.equal(amazonPriceNeedsAsOf(ago(1000), AMAZON_CACHE_MAX_AGE_MS, NOW), true);
});
