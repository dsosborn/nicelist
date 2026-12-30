import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { findEarlyReturnBugs, findEarlyReturnCalls } from "./early-return-lint.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const srcDir = path.join(here, "../resolver-src");
const manifest = JSON.parse(fs.readFileSync(path.join(srcDir, "manifest.json"), "utf8"));

function copySrc() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nicelist-resolvers-"));
  for (const file of fs.readdirSync(srcDir)) {
    fs.copyFileSync(path.join(srcDir, file), path.join(dir, file));
  }
  return dir;
}

test("current pipeline functions pass the per-call earlyReturn lint", () => {
  const bugs = findEarlyReturnBugs({ srcDir, manifest });
  assert.deepEqual(bugs, []);
});

test("the lint flags computed earlyReturn and unmarked nulls", () => {
  const dir = copySrc();
  fs.writeFileSync(
    path.join(dir, "syncClaims.js"),
    `export function request(ctx) {
  runtime["earlyReturn"]({ ok: true });
}
export function response(ctx) {
  return ctx.stash.result;
}
`,
  );
  fs.writeFileSync(
    path.join(dir, "putProfileIfMissing.js"),
    `export function request(ctx) {
  runtime.earlyReturn(null);
}
export function response(ctx) {
  return ctx.stash.result;
}
`,
  );
  const reasons = findEarlyReturnBugs({ srcDir: dir, manifest }).map((bug) => bug.reason);
  assert.equal(reasons.some((reason) => reason.includes("syncClaims") && reason.includes("finish()")), true);
  assert.equal(reasons.some((reason) => reason.includes("putProfileIfMissing") && reason.includes("early-return-null")), true);
  fs.rmSync(dir, { recursive: true, force: true });
});

test("the rewritten lint flags the pre-75 shopping delete bugs", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nicelist-pre75-"));
  fs.writeFileSync(
    path.join(dir, "batchShopping.js"),
    `export function request(ctx) {
  if (!slice.length) runtime.earlyReturn({ ok: true });
  return { operation: "BatchDeleteItem" };
}
export function response(ctx) {
  ctx.stash.result = true;
  return true;
}
`,
  );
  fs.writeFileSync(
    path.join(dir, "batchShoppingNext.js"),
    `export function request(ctx) {
  if (!slice.length) runtime.earlyReturn({ ok: true });
  return { operation: "BatchDeleteItem" };
}
export function response(ctx) {
  ctx.stash.result = true;
  return true;
}
`,
  );
  const preManifest = {
    pipelines: {
      "Mutation.deleteShoppingList": ["queryShopping", "batchShopping", "batchShoppingNext"],
      "Mutation.removeShoppingPerson": ["queryShopping", "batchShopping", "batchShoppingNext"],
    },
  };
  fs.writeFileSync(path.join(dir, "queryShopping.js"), "export function request() { return {}; }\nexport function response() { return []; }\n");
  const functions = new Set(findEarlyReturnBugs({ srcDir: dir, manifest: preManifest }).map((bug) => bug.function));
  assert.equal(functions.has("batchShopping"), true);
  assert.equal(functions.has("batchShoppingNext"), true);
  fs.rmSync(dir, { recursive: true, force: true });
});

test("findEarlyReturnCalls sees both dotted and computed calls", () => {
  const calls = findEarlyReturnCalls('runtime.earlyReturn(null);\nruntime["earlyReturn"](finish(ctx, true));\n');
  assert.deepEqual(
    calls.map((call) => call.arg),
    ["null", "finish(ctx, true)"],
  );
});

test("comments and regex literals do not hide an earlyReturn call", () => {
  const calls = findEarlyReturnCalls(`
    // runtime.earlyReturn(null)
    const pattern = /runtime\\.earlyReturn\\(/;
    runtime.earlyReturn({ data: {} }); // early-return-passthrough: empty batch
  `);
  assert.deepEqual(
    calls.map((call) => call.arg),
    ["{ data: {} }"],
  );
});
