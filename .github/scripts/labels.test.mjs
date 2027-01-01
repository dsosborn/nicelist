import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { labelsFile, parseLabels, syncLabels } from "./sync-labels.mjs";

const required = [
  "qa",
  "bug",
  "area:auth",
  "area:list",
  "area:shopping",
  "area:friends",
  "area:payments",
  "severity:blocker",
  "severity:major",
  "severity:minor",
  "env:production",
];

test("labels.yml defines the QA scheme", () => {
  const labels = parseLabels(fs.readFileSync(labelsFile(), "utf8"));
  for (const name of required) {
    const label = labels.find((item) => item.name === name);
    assert.ok(label, `missing ${name}`);
    assert.match(label.color, /^[0-9a-fA-F]{6}$/);
    assert.ok(label.description);
  }
});

test("sync creates a label and updates it when it already exists", async () => {
  const calls = [];
  await syncLabels([{ name: "area:list", color: "0e8a16", description: "Lists" }], {
    token: "token",
    repository: "dsosborn/nicelist",
    request: async (_token, method, apiPath) => {
      calls.push(`${method} ${apiPath}`);
      if (method === "POST") return { status: 422, ok: false };
      return { status: 200, ok: true };
    },
  });
  assert.deepEqual(calls, [
    "POST /repos/dsosborn/nicelist/labels",
    "PATCH /repos/dsosborn/nicelist/labels/area%3Alist",
  ]);
});
