import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { amazonHostOf, isAmazonImageUrl, isAmazonUrl } from "./amazon.mjs";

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
