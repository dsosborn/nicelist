import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { licenseFiles } from "../../scripts/copy-font-licenses.mjs";

const frontendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const fontsDir = path.join(frontendRoot, "src/fonts");

const files = [
  "plus-jakarta-sans-latin-wght-normal.woff2",
  "newsreader-latin-wght-normal.woff2",
  "ibm-plex-mono-latin-400-normal.woff2",
  "ibm-plex-mono-latin-500-normal.woff2",
  "ibm-plex-mono-latin-600-normal.woff2",
  "ibm-plex-mono-latin-700-normal.woff2",
  "OFL-plus-jakarta-sans.txt",
  "OFL-newsreader.txt",
  "OFL-ibm-plex-mono.txt",
];

describe("self-hosted fonts", () => {
  it("ships the three Light Glass families and their OFL licenses", () => {
    for (const file of files) {
      expect(fs.existsSync(path.join(fontsDir, file))).toBe(true);
    }
  });

  it("loads those files with next/font/local and does not call a font CDN", () => {
    const layout = fs.readFileSync(path.join(frontendRoot, "src/app/layout.tsx"), "utf8");
    const fonts = fs.readFileSync(path.join(fontsDir, "fonts.ts"), "utf8");
    const storybook = fs.readFileSync(path.join(frontendRoot, ".storybook/preview.tsx"), "utf8");
    expect(fonts).toContain('from "next/font/local"');
    expect(layout).toContain("@/fonts/fonts");
    expect(storybook).toContain("src/fonts/fonts.css");
    for (const source of [layout, fonts, storybook]) {
      expect(source).not.toMatch(/fonts\.googleapis|fonts\.gstatic|fontsource/);
    }
  });

  it("copies the OFL licenses into public/fonts from the source files", () => {
    execFileSync(process.execPath, ["scripts/copy-font-licenses.mjs"], {
      cwd: frontendRoot,
      stdio: "pipe",
    });
    for (const file of licenseFiles) {
      const copied = fs.readFileSync(path.join(frontendRoot, "public/fonts", file), "utf8");
      const source = fs.readFileSync(path.join(fontsDir, file), "utf8");
      expect(copied).toBe(source);
    }
    const pkg = JSON.parse(fs.readFileSync(path.join(frontendRoot, "package.json"), "utf8"));
    expect(pkg.scripts.build).toContain("copy-font-licenses.mjs");
  });
});
