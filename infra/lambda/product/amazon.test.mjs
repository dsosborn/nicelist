import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { amazonHostOf, amazonProductUrl, canonicalAmazonUrl, isAmazonImageUrl, isAmazonShortUrl, isAmazonUrl } from "./amazon.mjs";

const cases = JSON.parse(readFileSync(new URL("../../domain/amazon-cases.json", import.meta.url), "utf8"));

test("Amazon detection matches every row of the shared case table", () => {
  assert.ok(cases.length > 50);
  for (const row of cases) {
    assert.equal(isAmazonUrl(row.url), row.amazon, `isAmazonUrl(${JSON.stringify(row.url)})`);
    assert.equal(isAmazonImageUrl(row.url), row.amazonImage, `isAmazonImageUrl(${JSON.stringify(row.url)})`);
  }
});

test("amazonHostOf lowercases, drops scheme, userinfo, port, path and trailing dots", () => {
  assert.equal(amazonHostOf("HTTPS://User:Pw@WWW.Amazon.com.:443/dp/B0?x=1#y"), "www.amazon.com");
  assert.equal(amazonHostOf("amazon.com/dp/B0"), "amazon.com");
  assert.equal(amazonHostOf(undefined), "");
  assert.equal(amazonHostOf(null), "");
});

test("detection tolerates non-string input", () => {
  assert.equal(isAmazonUrl(undefined), false);
  assert.equal(isAmazonUrl(null), false);
  assert.equal(isAmazonImageUrl(undefined), false);
  assert.equal(isAmazonUrl(42), false);
});

test("canonicalAmazonUrl keeps a 10-character /dp/ASIN and drops affiliate and tracking params", () => {
  assert.equal(
    canonicalAmazonUrl("amazon.com/dp/B00TEST123?tag=foo-20&ascsubtag=bar"),
    "https://amazon.com/dp/B00TEST123",
  );
  assert.equal(
    canonicalAmazonUrl("https://www.amazon.de/gp/product/B0KETTLE12?linkCode=ll1&creativeASIN=B0KETTLE12"),
    "https://www.amazon.de/dp/B0KETTLE12",
  );
  assert.equal(
    canonicalAmazonUrl("https://www.amazon.com/dp/ASIN?tag=foo-20"),
    "https://www.amazon.com/dp/ASIN",
  );
  assert.equal(canonicalAmazonUrl("https://amzn.to/3abcXYZ?tag=foo-20"), "https://amzn.to/3abcXYZ");
  assert.equal(
    canonicalAmazonUrl("https://www.amazon.com/s?k=kettle&tag=foo-20&qid=1&sr=8-1"),
    "https://www.amazon.com/s?k=kettle",
  );
  assert.equal(canonicalAmazonUrl("https://shop.example.com/x?tag=foo"), "https://shop.example.com/x?tag=foo");
  assert.equal(canonicalAmazonUrl(""), "");
  assert.equal(canonicalAmazonUrl(null), null);
  assert.equal(isAmazonShortUrl("https://amzn.to/3abcXYZ"), true);
  assert.equal(isAmazonShortUrl("https://a.co/d/abc"), true);
  assert.equal(amazonProductUrl("https://www.amazon.com/dp/B00TEST123?tag=foo-20"), "https://www.amazon.com/dp/B00TEST123");
  assert.equal(amazonProductUrl("https://amzn.to/3abcXYZ"), null);
});
