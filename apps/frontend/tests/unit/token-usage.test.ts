import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const frontendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const repoRoot = path.resolve(frontendRoot, "../..");

const generated = new Set([
  path.join(frontendRoot, "src/ui/tokens.stylex.ts"),
  path.join(frontendRoot, "src/ui/tokens/tokens.css"),
  path.join(frontendRoot, "src/styles/tokens.stylex.ts"),
  path.join(repoRoot, "apps/extension/src/popup/tokens.stylex.ts"),
  path.join(repoRoot, "apps/extension/src/popup/tokens.css"),
]);

const scanRoots = [
  path.join(frontendRoot, "src"),
  path.join(frontendRoot, ".storybook"),
  path.join(repoRoot, "apps/extension/src"),
];

const textColorUse =
  /\bcolor\s*:\s*(?:colors\.(?:accentGold|focus)\b|var\(--color-(?:accentGold|focus)\))/;
const focusUse = /\bcolors\.focus\b|--color-focus\b/;

function walk(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return walk(full);
    return /\.(?:ts|tsx|css)$/.test(entry.name) ? [full] : [];
  });
}

function styleSources() {
  return scanRoots.flatMap(walk).filter((file) => !generated.has(file));
}

describe("gold and focus token usage", () => {
  it("does not use accentGold or focus as a text color", () => {
    const hits = styleSources().flatMap((file) => {
      const lines = fs.readFileSync(file, "utf8").split("\n");
      return lines.flatMap((line, index) =>
        textColorUse.test(line) ? [`${path.relative(repoRoot, file)}:${index + 1}: ${line.trim()}`] : [],
      );
    });
    expect(hits).toEqual([]);
  });

  it("uses focus only in the shared generated focus rule", () => {
    const hits = styleSources().flatMap((file) => {
      const lines = fs.readFileSync(file, "utf8").split("\n");
      return lines.flatMap((line, index) =>
        focusUse.test(line) ? [`${path.relative(repoRoot, file)}:${index + 1}: ${line.trim()}`] : [],
      );
    });
    expect(hits).toEqual([]);
  });
});
