import assert from "node:assert/strict";
import test from "node:test";
import { resolveGiftUrl } from "./index.mjs";

test("resolveGiftUrl skips validation when the stored URL is unchanged", async () => {
  const kept = await resolveGiftUrl("javascript:alert(1)", { keepUrl: true });
  assert.equal(kept.error, null);
  assert.equal(kept.url, "javascript:alert(1)");
  const short = await resolveGiftUrl("https://amzn.to/3abcXYZ", { keepUrl: true, resolveShort: false });
  assert.equal(short.error, null);
  assert.equal(short.url, "https://amzn.to/3abcXYZ");
});

test("resolveGiftUrl asks for a product page when an Amazon link is not a short link", async () => {
  const search = await resolveGiftUrl("https://www.amazon.com/s?k=kettle");
  assert.equal(search.error, "Paste the Amazon product page link, not a search or storefront link.");
  const wish = await resolveGiftUrl("https://www.amazon.com/hz/wishlist/ls/ABC");
  assert.equal(wish.error, "Paste the Amazon product page link, not a search or storefront link.");
  const store = await resolveGiftUrl("https://www.amazon.com/stores/page/ABC");
  assert.equal(store.error, "Paste the Amazon product page link, not a search or storefront link.");
  const short = await resolveGiftUrl("https://amzn.to/3abcXYZ", { resolveShort: false });
  assert.equal(short.error, null);
  assert.equal(short.url, "https://amzn.to/3abcXYZ");
});

test("resolveGiftUrl still canonicalizes a dirty Amazon product URL", async () => {
  const resolved = await resolveGiftUrl("https://www.amazon.com/dp/B00TEST123?tag=foo-20&ascsubtag=bar");
  assert.equal(resolved.error, null);
  assert.equal(resolved.url, "https://www.amazon.com/dp/B00TEST123");
});
