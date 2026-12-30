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

const priorResultNotes = {
  "batchShopping:36": "queryShopping does not set stash.result; finish(true) matches the finish() that already ran before the old earlyReturn.",
  "batchShoppingNext:7": "batchShopping sets stash.result to true when it ran; the empty second window already called finish(true) before earlyReturn.",
  "pokeWrite:36": "putProfileIfMissing sets stash.result, and pokeWrite already overwrote it with the poke payload before the old earlyReturn.",
  "removeChildEdges:18": "deleteListRow sets stash.result, and the old empty-key path already called finish(true) before earlyReturn.",
  "shapeThanks:7": "No earlier thank-you function sets stash.result; finish(null) matches the stash.result = null write this path already did.",
  "shapeThanks:18": "No earlier thank-you function sets stash.result; finish(shaped) matches the stash.result write this path already did.",
  "syncClaims:7": "updateGiftItem sets stash.result on a successful edit; this finish() replaces it with the owner gift view, same as before.",
  "syncClaims:9": "updateGiftItem can set stash.result; a missing currentGift returns { ok: true } and leaves that earlier value untouched.",
};

const { calls } = collectEarlyReturnCalls({ srcDir });
const rows = [
  "| file:line | argument | allowlisted | pipelines | stash writes in file | reason | prior stash.result |",
  "|---|---|---|---|---|---|---|",
];

for (const call of calls) {
  const source = fs.readFileSync(path.join(srcDir, call.file), "utf8");
  const entry = allowlist.entries.find((item) => item.function === call.function && item.arg === call.arg);
  const reason = entry ? entry.reason : "missing allowlist reason";
  const writes = stashWrites(source);
  const prior =
    priorResultNotes[call.function + ":" + call.line] ||
    (call.finish ? "finish() writes stash.result." : "This call does not write stash.result.");
  rows.push(
    "| " +
      [
        call.file + ":" + call.line,
        "`" + call.arg + "`",
        "allowlisted",
        pipelinesFor(manifest, call.function).join(", ") || "(none)",
        writes.length ? writes.join(", ") : "(none)",
        reason,
        prior,
      ]
        .map(cell)
        .join(" | ") +
      " |",
  );
}

process.stdout.write(rows.join("\n") + "\n");
