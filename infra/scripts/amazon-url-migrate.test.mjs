import assert from "node:assert/strict";
import test from "node:test";
import {
  canonicalStoredUrl,
  decodeCursor,
  encodeCursor,
  inspectStoredUrl,
  maskHost,
  parseArgs,
  planUrlMigration,
} from "./amazon-url-migrate.mjs";

const s = (value) => ({ S: value });

test("migration parseArgs defaults to dry run and rejects an unknown prefix", () => {
  assert.equal(parseArgs(["--prefix", "nicelist-dev"]).apply, false);
  assert.equal(parseArgs(["--prefix", "nicelist-dev", "--apply"]).apply, true);
  assert.throws(() => parseArgs(["--prefix", "other"]), /prefix/);
});

test("canonicalStoredUrl rewrites a dirty product URL and resolves a short link", async () => {
  assert.equal((await canonicalStoredUrl("https://www.amazon.com/dp/B00TEST123?tag=foo-20")).url, "https://www.amazon.com/dp/B00TEST123");
  assert.equal(
    (await canonicalStoredUrl("https://amzn.to/3abcXYZ", async () => ({ url: "https://www.amazon.com/dp/B00TEST123" }))).url,
    "https://www.amazon.com/dp/B00TEST123",
  );
  assert.equal((await canonicalStoredUrl("https://shop.example.com/mug?tag=keep")).url, "https://shop.example.com/mug?tag=keep");
  assert.equal((await canonicalStoredUrl("HTTPS://WWW.AMAZON.COM/dp/B00TEST123?tag=foo-20")).url, "https://www.amazon.com/dp/B00TEST123");
  assert.equal(maskHost("https://www.amazon.com/dp/B00TEST123?tag=secret"), "www.amazon.com");
});

test("canonicalStoredUrl reports unsafe schemes and unparseable URLs without rewriting them", async () => {
  assert.equal(inspectStoredUrl("javascript:alert(1)").status, "unsafe");
  assert.equal((await canonicalStoredUrl("javascript:alert(1)")).unsafe, true);
  assert.equal((await canonicalStoredUrl("not a url")).unparseable, true);
  assert.equal((await canonicalStoredUrl("https://www.amazon.com./dp/B000000000?tag=foo-20")).unparseable, true);
});

test("planUrlMigration is idempotent for already canonical rows", async () => {
  const rows = [
    { listId: s("list-1"), sk: s("1"), url: s("https://www.amazon.com/dp/B00TEST123") },
    { listId: s("list-1"), sk: s("2"), url: s("https://www.amazon.com/dp/B00TEST123?tag=foo-20") },
  ];
  const first = await planUrlMigration(rows);
  assert.equal(first.updates.length, 1);
  assert.equal(first.updates[0].to, "https://www.amazon.com/dp/B00TEST123");
  const again = await planUrlMigration([{ listId: s("list-1"), sk: s("2"), url: s(first.updates[0].to) }]);
  assert.equal(again.updates.length, 0);
});

test("planUrlMigration reports an unresolved short link by gift, list, and host", async () => {
  const plan = await planUrlMigration(
    [{ listId: s("list-9"), sk: s("PLAN#1"), id: s("gift-9"), url: s("https://amzn.to/missing") }],
    async () => ({ url: null }),
  );
  assert.deepEqual(plan.unresolved, [{ giftId: "gift-9", listId: "list-9", host: "amzn.to" }]);
  assert.equal(parseArgs(["--prefix", "nicelist", "--apply", "--allow-unresolved"]).allowUnresolved, true);
});

test("planUrlMigration reports unsafe and unparseable rows and never rewrites them", async () => {
  const plan = await planUrlMigration([
    { listId: s("list-2"), sk: s("1"), id: s("gift-js"), url: s("javascript:alert(1)") },
    { listId: s("list-2"), sk: s("2"), id: s("gift-bad"), url: s("https://") },
  ]);
  assert.equal(plan.updates.length, 0);
  assert.deepEqual(plan.unsafe, [{ giftId: "gift-js", listId: "list-2", host: "javascript" }]);
  assert.equal(plan.unparseable[0].giftId, "gift-bad");
});

test("the printed cursor round-trips through --cursor and carries unresolved and unsafe counts", () => {
  const token = encodeCursor({ table: "shopping", token: "page-2", unresolved: 3, unsafe: 1, unparseable: 2 });
  const parsed = parseArgs(["--prefix", "nicelist", "--cursor", token]);
  assert.deepEqual(parsed.cursor, decodeCursor(token));
  assert.equal(encodeCursor(parsed.cursor), token);
  assert.equal(parsed.cursor.unresolved, 3);
  assert.equal(parsed.cursor.unsafe, 1);
  assert.equal(parsed.cursor.unparseable, 2);
  assert.equal(parsed.cursor.table, "shopping");
  assert.equal(parsed.cursor.token, "page-2");
});
