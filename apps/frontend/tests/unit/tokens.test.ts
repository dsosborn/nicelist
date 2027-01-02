import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { validateDocuments } from "../../scripts/generate-tokens.mjs";

const frontendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const repoRoot = path.resolve(frontendRoot, "../..");

const color = (hex: string) => ({
  $type: "color",
  $value: { colorSpace: "srgb", components: [0, 0, 0], hex },
});

const required = {
  focus: color("#96691f"),
  focusHalo: color("#ffffff"),
};

function read(rel: string) {
  return fs.readFileSync(path.join(repoRoot, rel), "utf8");
}

describe("design tokens", () => {
  it("keeps the StyleX file in sync with the DTCG JSON", () => {
    execFileSync(process.execPath, ["scripts/generate-tokens.mjs", "--check"], {
      cwd: frontendRoot,
      stdio: "pipe",
    });
  });

  it("emits CSS variables and the shared focus ring from the token files", () => {
    const css = read("apps/frontend/src/ui/tokens/tokens.css");
    const extensionCss = read("apps/extension/src/popup/tokens.css");
    for (const sheet of [css, extensionCss]) {
      expect(sheet).toContain("--color-focus: #96691f;");
      expect(sheet).toContain("--color-focusHalo: #ffffff;");
      expect(sheet).toContain("--color-borderStrong: #93765e;");
      expect(sheet).toContain("--color-accent: #775b47;");
      expect(sheet).toContain("--blur-card: 28px;");
      expect(sheet).toContain("--color-onPhoto: #ffffff;");
      expect(sheet).toContain("--color-photoFallback: #3a2416;");
      expect(sheet).toContain("--color-photoScrim: #1c1410;");
      expect(sheet).toContain("outline: 2px solid var(--color-focus);");
      expect(sheet).toContain("outline-offset: 2px;");
      expect(sheet).toContain("box-shadow: 0 0 0 6px var(--color-focusHalo);");
      expect(sheet).toContain("@media (forced-colors: active)");
      expect(sheet).toContain('[data-theme="dark"]');
    }
    expect(css).toContain("--color-statusOpenBg: #40372c;");
    expect(css).toContain("--color-statusTakenBg: #443528;");
    expect(css).toContain("--color-statusBoughtBg: #43322a;");
    expect(css).toContain("--color-errorBg: #46352d;");
  });

  it("rejects a dark color that is not in the light file", () => {
    expect(() =>
      validateDocuments(
        { color: { background: color("#ffffff"), ...required } },
        { color: { missing: color("#000000"), ...required } },
      ),
    ).toThrow(/missing/);
  });

  it("rejects an unexported token group", () => {
    expect(() =>
      validateDocuments(
        {
          color: { background: color("#ffffff"), ...required },
          mystery: { glow: color("#000000") },
        },
        { color: { background: color("#000000"), ...required } },
      ),
    ).toThrow(/mystery/);
  });

  it("rejects a token missing $type or $value", () => {
    expect(() =>
      validateDocuments(
        { color: { background: { $value: color("#ffffff").$value }, ...required } },
        { color: { ...required } },
      ),
    ).toThrow(/\$type/);
    expect(() =>
      validateDocuments(
        { color: { background: { $type: "color" }, ...required } },
        { color: { ...required } },
      ),
    ).toThrow(/\$value/);
  });

  it("rejects invalid CSS colors and dimensions", () => {
    expect(() =>
      validateDocuments(
        { color: { background: color("#zzzzzz"), ...required } },
        { color: { ...required } },
      ),
    ).toThrow(/hex|color/);
    expect(() =>
      validateDocuments(
        { color: { background: color("#000; } body{"), ...required } },
        { color: { ...required } },
      ),
    ).toThrow(/hex|color/);
    expect(() =>
      validateDocuments(
        {
          color: { ...required },
          space: { sm: { $type: "dimension", $value: { value: "8", unit: "px" } } },
        },
        { color: { ...required } },
      ),
    ).toThrow(/dimension/);
  });

  it("rejects a token name that is not a CSS identifier", () => {
    expect(() =>
      validateDocuments(
        { color: { "evil; } body{color:red} .x": color("#ffffff"), ...required } },
        { color: { ...required } },
      ),
    ).toThrow(/invalid token name/);
  });

  it("fails when focus or focusHalo is missing from either theme", () => {
    expect(() =>
      validateDocuments(
        { color: { background: color("#ffffff"), focus: required.focus } },
        { color: { background: color("#000000"), ...required } },
      ),
    ).toThrow(/focusHalo/);
    expect(() =>
      validateDocuments(
        { color: { background: color("#ffffff"), ...required } },
        { color: { background: color("#000000"), focus: required.focus } },
      ),
    ).toThrow(/focusHalo/);
  });
});
