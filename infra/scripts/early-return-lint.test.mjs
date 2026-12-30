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
const allowlistPath = path.join(here, "early-return-allowlist.json");

function copySrc() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nicelist-resolvers-"));
  for (const file of fs.readdirSync(srcDir)) {
    fs.copyFileSync(path.join(srcDir, file), path.join(dir, file));
  }
  return dir;
}

function probeBugs(body) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nicelist-probe-"));
  const src =
    body.includes("export function") || body.startsWith("import ")
      ? body
      : `import { runtime } from "@aws-appsync/utils";\nexport function request(ctx) {\n${body}\n}\nexport function response(ctx) { return ctx.result; }\n`;
  fs.writeFileSync(path.join(dir, "probe.js"), src.endsWith("\n") ? src : src + "\n");
  const emptyAllowlist = path.join(dir, "allowlist.json");
  fs.writeFileSync(emptyAllowlist, JSON.stringify({ entries: [] }));
  try {
    return findEarlyReturnBugs({
      srcDir: dir,
      manifest: { pipelines: { "Q.x": ["probe"] } },
      allowlistPath: emptyAllowlist,
    });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function assertFlagged(name, body) {
  test(name, () => {
    const bugs = probeBugs(body);
    assert.equal(bugs.length > 0, true, name + " should fail the lint");
  });
}

test("current resolver sources pass the earlyReturn allowlist lint", () => {
  assert.deepEqual(findEarlyReturnBugs({ srcDir, manifest, allowlistPath }), []);
});

test("the old shopping delete earlyReturn fails unless the allowlist is edited", () => {
  const dir = copySrc();
  fs.writeFileSync(
    path.join(dir, "batchShopping.js"),
    `import { util, runtime } from "@aws-appsync/utils";
export function request(ctx) {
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
    `import { util, runtime } from "@aws-appsync/utils";
export function request(ctx) {
  if (!slice.length) runtime.earlyReturn({ ok: true });
  return { operation: "BatchDeleteItem" };
}
export function response(ctx) {
  ctx.stash.result = true;
  return true;
}
`,
  );
  const bugs = findEarlyReturnBugs({ srcDir: dir, manifest, allowlistPath });
  assert.equal(bugs.some((bug) => bug.function === "batchShopping"), true);
  assert.equal(bugs.some((bug) => bug.function === "batchShoppingNext"), true);
  fs.rmSync(dir, { recursive: true, force: true });
});

test("two allowlist entries can share a function and argument when each skip has its own reason", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nicelist-split-"));
  fs.writeFileSync(
    path.join(dir, "probe.js"),
    `import { runtime } from "@aws-appsync/utils";
export function request(ctx) {
  if (!ctx.args.id) runtime.earlyReturn(null);
  if (!ctx.args.url) runtime.earlyReturn(null);
  return {};
}
export function response(ctx) { return null; }
`,
  );
  const allowlist = path.join(dir, "allowlist.json");
  fs.writeFileSync(
    allowlist,
    JSON.stringify({
      entries: [
        { function: "probe", arg: "null", count: 1, reason: "missing id" },
        { function: "probe", arg: "null", count: 1, reason: "missing url" },
      ],
    }),
  );
  const bugs = findEarlyReturnBugs({ srcDir: dir, manifest: { pipelines: { "Q.x": ["probe"] } }, allowlistPath: allowlist });
  assert.deepEqual(bugs, []);
  fs.rmSync(dir, { recursive: true, force: true });
});

test("an allowlist count mismatch fails", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nicelist-count-"));
  fs.writeFileSync(
    path.join(dir, "probe.js"),
    `import { runtime } from "@aws-appsync/utils";
export function request(ctx) { runtime.earlyReturn(null); }
export function response(ctx) { return null; }
`,
  );
  const allowlist = path.join(dir, "allowlist.json");
  fs.writeFileSync(
    allowlist,
    JSON.stringify({ entries: [{ function: "probe", arg: "null", count: 2, reason: "expected two calls" }] }),
  );
  const bugs = findEarlyReturnBugs({ srcDir: dir, manifest: { pipelines: { "Q.x": ["probe"] } }, allowlistPath: allowlist });
  assert.equal(bugs.some((bug) => bug.reason.includes("count is 1")), true);
  fs.rmSync(dir, { recursive: true, force: true });
});

test("a finish() earlyReturn still needs an allowlist entry", () => {
  const dir = copySrc();
  const file = path.join(dir, "updateGiftItem.js");
  fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace("runtime.earlyReturn(null);", "runtime.earlyReturn(finish(ctx, ctx.stash.list));"));
  const allowlist = JSON.parse(fs.readFileSync(allowlistPath, "utf8"));
  allowlist.entries = allowlist.entries.filter((entry) => entry.function !== "updateGiftItem");
  const nextAllowlist = path.join(dir, "allowlist.json");
  fs.writeFileSync(nextAllowlist, JSON.stringify(allowlist));
  const bugs = findEarlyReturnBugs({ srcDir: dir, manifest, allowlistPath: nextAllowlist });
  assert.equal(bugs.some((bug) => bug.function === "updateGiftItem"), true);
  fs.rmSync(dir, { recursive: true, force: true });
});

test("a local finish function fails the lint", () => {
  const bugs = probeBugs(`function finish(ctx, v) { return v; }\nruntime.earlyReturn(finish(ctx, true));`);
  assert.equal(bugs.some((bug) => bug.reason.includes("finish")), true);
});

test("an earlyReturn call with a second argument fails", () => {
  const bugs = probeBugs(`runtime.earlyReturn(null, { skipTo: "END" });`);
  assert.equal(bugs.some((bug) => bug.reason.includes("exactly one argument")), true);
});

test("globalThis, eval, Function, and with fail the lint", () => {
  for (const body of ["globalThis.x = 1;", "eval('1');", "Function('return 1');", "with (ctx) { return ctx; }"]) {
    assert.equal(probeBugs(body).length > 0, true, body);
  }
});

test("an unused allowlist entry fails", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nicelist-unused-"));
  fs.writeFileSync(path.join(dir, "probe.js"), `export function request() { return {}; }\nexport function response() { return null; }\n`);
  const allowlist = path.join(dir, "allowlist.json");
  fs.writeFileSync(
    allowlist,
    JSON.stringify({ entries: [{ function: "probe", arg: "null", count: 1, reason: "no longer used" }] }),
  );
  const bugs = findEarlyReturnBugs({ srcDir: dir, manifest: { pipelines: { "Q.x": ["probe"] } }, allowlistPath: allowlist });
  assert.equal(bugs.some((bug) => bug.reason.includes("unused allowlist entry")), true);
  fs.rmSync(dir, { recursive: true, force: true });
});

test("files outside the pipeline list are still scanned", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nicelist-scan-"));
  for (const name of ["unit", "helper", "pipeline"]) {
    fs.writeFileSync(
      path.join(dir, name + ".js"),
      `import { runtime } from "@aws-appsync/utils";\nexport function request(ctx) { runtime.earlyReturn({ ok: true }); }\n`,
    );
  }
  const allowlist = path.join(dir, "allowlist.json");
  fs.writeFileSync(allowlist, JSON.stringify({ entries: [] }));
  const bugs = findEarlyReturnBugs({
    srcDir: dir,
    manifest: { pipelines: { "Q.x": [] }, units: { "Q.y": "unit" } },
    allowlistPath: allowlist,
  });
  assert.equal(bugs.some((bug) => bug.function === "unit"), true);
  assert.equal(bugs.some((bug) => bug.function === "helper"), true);
  assert.equal(bugs.some((bug) => bug.function === "pipeline"), true);
  fs.rmSync(dir, { recursive: true, force: true });
});

const probes = {
  "baseline dotted unmarked": `runtime.earlyReturn({ ok: true });`,
  "computed literal": `runtime["earlyReturn"]({ ok: true });`,
  "optional chaining member": `runtime?.earlyReturn({ ok: true });`,
  "optional call": `runtime.earlyReturn?.({ ok: true });`,
  destructuring: `const { earlyReturn } = runtime; earlyReturn({ ok: true });`,
  "destructuring renamed": `const { earlyReturn: er } = runtime; er({ ok: true });`,
  "alias runtime": `const rt = runtime; rt.earlyReturn({ ok: true });`,
  "alias runtime computed": `const rt = runtime; rt["earlyReturn"]({ ok: true });`,
  "concat key": `runtime["early" + "Return"]({ ok: true });`,
  "template key": "runtime[`earlyReturn`]({ ok: true });",
  "unicode escape key": `runtime["early\\u0052eturn"]({ ok: true });`,
  "unicode escape identifier": `runtime.early\\u0052eturn({ ok: true });`,
  "call/apply": `runtime.earlyReturn.call(runtime, { ok: true });`,
  "Reflect.apply": `Reflect.apply(runtime.earlyReturn, runtime, [{ ok: true }]);`,
  "indirect via object": `const h = { er: runtime.earlyReturn }; h.er({ ok: true });`,
  "comma expression callee": `(0, runtime.earlyReturn)({ ok: true });`,
  "namespace import": `import * as u from "@aws-appsync/utils"; u.runtime.earlyReturn({ ok: true });`,
  "finish alias": `const f = finish; runtime.earlyReturn(f(ctx, true));`,
  "finish member": `runtime.earlyReturn(helpers.finish(ctx, true));`,
  "null via void 0? undefined arg": `runtime.earlyReturn(undefined); // early-return-passthrough: x`,
  "null marker empty reason": `runtime.earlyReturn(null); // early-return-null:`,
  "null marker whitespace reason": `runtime.earlyReturn(null); // early-return-null:    `,
  "null marker no colon space": `runtime.earlyReturn(null); // early-return-null:x`,
  "passthrough marker empty": `runtime.earlyReturn({ ok: true }); // early-return-passthrough:`,
  "passthrough on null": `runtime.earlyReturn(null); // early-return-passthrough: reason`,
  "null marker on passthrough": `runtime.earlyReturn({ ok: true }); // early-return-null: reason`,
  "marker in string on same line": `runtime.earlyReturn({ ok: true }); const s = "// early-return-passthrough: reason";`,
  "marker in block comment": `runtime.earlyReturn({ ok: true }); /* early-return-passthrough: reason */`,
  "marker previous line, col0": `// early-return-passthrough: reason\nruntime.earlyReturn({ ok: true });`,
  "marker previous line, indent 2": `  // early-return-passthrough: reason\n  runtime.earlyReturn({ ok: true });`,
  "marker next line": `runtime.earlyReturn({ ok: true });\n// early-return-passthrough: reason`,
  "marker two lines above": `// early-return-passthrough: reason\n\nruntime.earlyReturn({ ok: true });`,
  "marker on line above unrelated, call col0": `foo(); // early-return-passthrough: reason\nruntime.earlyReturn({ ok: true });`,
  "marker trailing previous statement same?": `const a = 1; // early-return-passthrough: reason\nruntime.earlyReturn({ ok: true });`,
  "marker end of multiline call, next line": `runtime.earlyReturn(\n  { ok: true }\n); // early-return-passthrough: reason`,
  "marker on opening line of multiline call": `runtime.earlyReturn( // early-return-passthrough: reason\n  { ok: true }\n);`,
  "marker belongs to previous call same line": `runtime.earlyReturn(finish(ctx, 1)); runtime.earlyReturn({ ok: true }); // early-return-passthrough: reason`,
  "marker for first of two calls same line": `runtime.earlyReturn({ ok: true }); runtime.earlyReturn(null); // early-return-null: reason`,
  "bogus reason text": `runtime.earlyReturn(ctx.stash.list); // early-return-passthrough: .`,
  "earlyReturn in response handler": `import { runtime } from "@aws-appsync/utils";\nexport function response(ctx) { runtime.earlyReturn({ ok: true }); }`,
  "undefined arg unmarked": `runtime.earlyReturn(undefined);`,
  "no arg unmarked": `runtime.earlyReturn();`,
  "namespace import statement": `import * as u from "@aws-appsync/utils";\nexport function request(ctx) { u.runtime.earlyReturn({ ok: true }); }`,
  "marker previous line indent 1": ` // early-return-passthrough: reason\n runtime.earlyReturn({ ok: true });`,
  "marker on line above crlf": `// early-return-passthrough: reason\r\nruntime.earlyReturn({ ok: true });`,
  "runtime function parameter": `import { runtime } from "@aws-appsync/utils";\nexport function request(runtime) { runtime.earlyReturn(finish(ctx, true)); }`,
  "runtime variable": `import { runtime } from "@aws-appsync/utils";\nexport function request(ctx) { const runtime = ctx; return runtime; }`,
  "runtime catch binding": `import { runtime } from "@aws-appsync/utils";\nexport function request(ctx) { try { return ctx; } catch (runtime) { return runtime; } }`,
  "runtime class declaration": `import { runtime } from "@aws-appsync/utils";\nclass runtime {}\nexport function request(ctx) { return ctx; }`,
  "runtime function declaration": `import { runtime } from "@aws-appsync/utils";\nfunction runtime() {}\nexport function request(ctx) { return ctx; }`,
  "renamed runtime import": `import { runtime as rt } from "@aws-appsync/utils";\nexport function request(ctx) { rt.earlyReturn({ ok: true }); }`,
};

for (const [name, body] of Object.entries(probes)) assertFlagged(name, body);

test("an import from a source other than @aws-appsync/utils fails", () => {
  const bugs = probeBugs(`import { util } from "./other.js";\nexport function request(ctx) { return ctx; }`);
  assert.equal(bugs.some((bug) => bug.reason.includes("@aws-appsync/utils")), true);
});

test("a string import name is compared like an identifier", () => {
  const bugs = probeBugs(`import { "runtime" as rt } from "@aws-appsync/utils";\nexport function request(ctx) { rt.earlyReturn({ ok: true }); }`);
  assert.equal(bugs.some((bug) => bug.reason.includes("runtime")), true);
});

test("a string finish import fails", () => {
  const bugs = probeBugs(`import { "finish" as f } from "@aws-appsync/utils";\nexport function request(ctx) { return f; }`);
  assert.equal(bugs.some((bug) => bug.reason.includes("finish")), true);
});

test("the shared pass marks finish() earlyReturn arguments", async () => {
  const { collectEarlyReturnCalls } = await import("./early-return-lint.mjs");
  const calls = collectEarlyReturnCalls({ srcDir }).calls;
  assert.equal(calls.some((call) => call.file === "putProfileIfMissing.js" && call.finish), true);
  assert.equal(calls.some((call) => call.file === "reserveWrite.js" && call.arg.startsWith("finish(") && call.finish), true);
});
