import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { validateDocuments } from "../../scripts/generate-tokens.mjs";

const frontendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

const color = (hex: string) => ({
  $type: "color",
  $value: { colorSpace: "srgb", components: [0, 0, 0], hex },
});

describe("design tokens", () => {
  it("keeps the StyleX file in sync with the DTCG JSON", () => {
    execFileSync(process.execPath, ["scripts/generate-tokens.mjs", "--check"], {
      cwd: frontendRoot,
      stdio: "pipe",
    });
  });

  it("rejects a dark color that is not in the light file", () => {
    expect(() =>
      validateDocuments(
        { color: { background: color("#ffffff") } },
        { color: { missing: color("#000000") } },
      ),
    ).toThrow(/missing/);
  });

  it("rejects an unexported token group", () => {
    expect(() =>
      validateDocuments(
        {
          color: { background: color("#ffffff") },
          mystery: { glow: color("#000000") },
        },
        { color: { background: color("#000000") } },
      ),
    ).toThrow(/mystery/);
  });

  it("rejects a token missing $type or $value", () => {
    expect(() =>
      validateDocuments(
        { color: { background: { $value: color("#ffffff").$value } } },
        { color: {} },
      ),
    ).toThrow(/\$type/);
    expect(() =>
      validateDocuments(
        { color: { background: { $type: "color" } } },
        { color: {} },
      ),
    ).toThrow(/\$value/);
  });
});
