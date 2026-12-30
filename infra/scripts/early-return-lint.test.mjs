import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { findEarlyReturnBugs } from "./early-return-lint.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const srcDir = path.join(here, "../resolver-src");
const manifest = JSON.parse(fs.readFileSync(path.join(srcDir, "manifest.json"), "utf8"));
const pipelineSource = fs.readFileSync(path.join(srcDir, "pipeline.js"), "utf8");

function copySrc() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nicelist-resolvers-"));
  for (const file of fs.readdirSync(srcDir)) {
    fs.copyFileSync(path.join(srcDir, file), path.join(dir, file));
  }
  return dir;
}

test("current resolvers keep stash.result across early returns", () => {
  const bugs = findEarlyReturnBugs({ srcDir, manifest, pipelineSource });
  assert.deepEqual(bugs, []);
});

test("the lint catches the updateGift and me early-return bug", () => {
  const dir = copySrc();
  fs.writeFileSync(
    path.join(dir, "putProfileIfMissing.js"),
    `import { util, runtime } from "@aws-appsync/utils";

export function request(ctx) {
  if (ctx.stash.profile) {
    runtime.earlyReturn(ctx.stash.profile);
  }
  return { operation: "PutItem" };
}

export function response(ctx) {
  ctx.stash.result = { id: ctx.stash.userId };
  return ctx.stash.result;
}
`,
  );
  fs.writeFileSync(
    path.join(dir, "syncClaims.js"),
    `import { util, runtime } from "@aws-appsync/utils";

export function request(ctx) {
  const change = ctx.stash.claimChange || { put: [], remove: [] };
  if (!change.put.length && !change.remove.length) runtime.earlyReturn({ ok: true });
  return { operation: "BatchPutItem" };
}

export function response(ctx) {
  ctx.stash.result = ctx.stash.currentGift;
  return ctx.stash.result;
}
`,
  );
  fs.writeFileSync(
    path.join(dir, "updateGiftItem.js"),
    `import { util } from "@aws-appsync/utils";

export function request(ctx) {
  return { operation: "UpdateItem" };
}

export function response(ctx) {
  return ctx.stash.currentGift;
}
`,
  );
  const bugs = findEarlyReturnBugs({ srcDir: dir, manifest, pipelineSource });
  const pipelines = bugs.map((bug) => bug.pipeline).sort();
  assert.deepEqual(pipelines, ["Mutation.updateGift", "Query.me"]);
  fs.rmSync(dir, { recursive: true, force: true });
});
