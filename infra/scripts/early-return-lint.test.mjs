import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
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
  const archive = execFileSync("git", ["archive", "7fe131c", "infra/resolver-src"], {
    cwd: path.join(here, "../.."),
  });
  execFileSync("tar", ["-x", "-C", dir], { input: archive });
  const preSrc = path.join(dir, "infra/resolver-src");
  const preManifest = JSON.parse(fs.readFileSync(path.join(preSrc, "manifest.json"), "utf8"));
  const bugs = findEarlyReturnBugs({ srcDir: preSrc, manifest: preManifest });
  const functions = new Set(bugs.map((bug) => bug.function));
  assert.equal(functions.has("batchShopping"), true);
  assert.equal(functions.has("batchShoppingNext"), true);
  assert.equal(preManifest.pipelines["Mutation.deleteShoppingList"].includes("batchShopping"), true);
  assert.equal(preManifest.pipelines["Mutation.removeShoppingPerson"].includes("batchShoppingNext"), true);
  fs.rmSync(dir, { recursive: true, force: true });
});

test("findEarlyReturnCalls sees both dotted and computed calls", () => {
  const calls = findEarlyReturnCalls('runtime.earlyReturn(null);\nruntime["earlyReturn"](finish(ctx, true));\n');
  assert.deepEqual(
    calls.map((call) => call.arg),
    ["null", "finish(ctx, true)"],
  );
});
