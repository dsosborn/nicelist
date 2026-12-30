import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { collectEarlyReturnCalls, pipelinesFor, stashWrites } from "./early-return-lint.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const srcDir = path.join(here, "../resolver-src");
const manifest = JSON.parse(fs.readFileSync(path.join(srcDir, "manifest.json"), "utf8"));
const allowlist = JSON.parse(fs.readFileSync(path.join(here, "early-return-allowlist.json"), "utf8"));

function cell(value) {
  return String(value).replaceAll("|", "\\|").replaceAll("\n", " ");
}

const { calls } = collectEarlyReturnCalls({ srcDir });
const rows = [
  "| file:line | argument | allowlisted or finish() | pipelines | stash writes | reason |",
  "|---|---|---|---|---|---|",
];

for (const call of calls) {
  const source = fs.readFileSync(path.join(srcDir, call.file), "utf8");
  const entry = allowlist.entries.find((item) => item.function === call.function && item.arg === call.arg);
  const kind = call.finish ? "finish()" : "allowlisted";
  const finishReasons = {
    batchShopping: "finish(ctx, true) stores the Boolean delete result before the empty first window skips the response handler.",
    batchShoppingNext: "finish(ctx, true) stores the Boolean delete result before the empty second window skips the response handler.",
    pokeWrite: "The existing poke is already in stash.result; finish() keeps that payload for invokeNotify and the pipeline response.",
    putProfileIfMissing: "The existing profile is shaped with profileView and finish() so Query.me still returns Profile!.",
    removeChildEdges: "finish(ctx, true) stores the Boolean removeChild result when there are no relationship keys to delete.",
    reserveWrite: "The caller already reserved the gift; finish() returns the shopper gift view without writing again.",
    shapeThanks: "finish() stores the thank-you payload, or null for a missing query list, before the response handler is skipped.",
    syncClaims: "Quantity did not change, so finish() returns the owner gift view and skips the claim write.",
  };
  const reason = call.finish
    ? finishReasons[call.function] || "finish() writes stash.result before the response handler is skipped."
    : entry
      ? entry.reason
      : "missing allowlist reason";
  const writes = stashWrites(source);
  rows.push(
    "| " +
      [
        call.file + ":" + call.line,
        "`" + call.arg + "`",
        kind,
        pipelinesFor(manifest, call.function).join(", ") || "(none)",
        writes.length ? writes.join(", ") : "(none)",
        reason,
      ]
        .map(cell)
        .join(" | ") +
      " |",
  );
}

process.stdout.write(rows.join("\n") + "\n");
