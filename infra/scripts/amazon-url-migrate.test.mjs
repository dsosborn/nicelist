import assert from "node:assert/strict";
import test from "node:test";
import { canonicalStoredUrl, parseArgs, planUrlMigration } from "./amazon-url-migrate.mjs";

const s = (value) => ({ S: value });

test("migration parseArgs defaults to dry run and rejects an unknown prefix", () => {
  assert.equal(parseArgs(["--prefix", "nicelist-dev"]).apply, false);
  assert.equal(parseArgs(["--prefix", "nicelist-dev", "--apply"]).apply, true);
  assert.throws(() => parseArgs(["--prefix", "other"]), /prefix/);
});

test("canonicalStoredUrl rewrites a dirty product URL and resolves a short link", async () => {
  assert.equal(await canonicalStoredUrl("https://www.amazon.com/dp/B00TEST123?tag=foo-20"), "https://www.amazon.com/dp/B00TEST123");
  assert.equal(
    await canonicalStoredUrl("https://amzn.to/3abcXYZ", async () => ({ url: "https://www.amazon.com/dp/B00TEST123" })),
    "https://www.amazon.com/dp/B00TEST123",
  );
  assert.equal(await canonicalStoredUrl("https://shop.example.com/mug?tag=keep"), "https://shop.example.com/mug?tag=keep");
});

test("planUrlMigration is idempotent for already canonical rows", async () => {
  const rows = [
    { listId: s("list-1"), sk: s("1"), url: s("https://www.amazon.com/dp/B00TEST123") },
    { listId: s("list-1"), sk: s("2"), url: s("https://www.amazon.com/dp/B00TEST123?tag=foo-20") },
  ];
  const first = await planUrlMigration(rows);
  assert.equal(first.length, 1);
  assert.equal(first[0].to, "https://www.amazon.com/dp/B00TEST123");
  const again = await planUrlMigration([{ listId: s("list-1"), sk: s("2"), url: s(first[0].to) }]);
  assert.equal(again.length, 0);
});
