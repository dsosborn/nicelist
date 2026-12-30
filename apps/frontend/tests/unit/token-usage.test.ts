import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { findFocusUses, findGoldColorUses, relativeHit } from "./token-usage";

const frontendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const repoRoot = path.resolve(frontendRoot, "../..");

const generated = new Set([
  path.join(frontendRoot, "src/ui/tokens.stylex.ts"),
  path.join(frontendRoot, "src/ui/tokens/tokens.css"),
  path.join(frontendRoot, "src/styles/tokens.stylex.ts"),
  path.join(repoRoot, "apps/extension/src/popup/tokens.stylex.ts"),
  path.join(repoRoot, "apps/extension/src/popup/tokens.css"),
]);

const artwork = new Set([
  path.join(frontendRoot, "src/ui/avatars.tsx"),
  path.join(repoRoot, "apps/extension/src/popup/marks.tsx"),
]);

const rgbaHelper = path.join(frontendRoot, "src/ui/withAlpha.ts");

const scanRoots = [
  path.join(frontendRoot, "src"),
  path.join(frontendRoot, ".storybook"),
  path.join(repoRoot, "apps/extension/src"),
];

const colorLiteral = /(?<![\w-])#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b|rgba?\(/;

// remove in M1: Sign in becomes strong glass
const literalAllowlist = [
  {
    file: path.join(frontendRoot, "src/app/homeStyles.ts"),
    literals: ["rgba(255, 255, 255, 0.42)", "rgba(255, 255, 255, 0.12)"],
  },
];

function withoutAllowedLiterals(file: string, line: string) {
  const entry = literalAllowlist.find((item) => item.file === file);
  if (!entry) return line;
  return entry.literals.reduce((text, literal) => text.replaceAll(literal, ""), line);
}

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

function shippedStyleSources() {
  return styleSources().filter((file) => !artwork.has(file) && file !== rgbaHelper);
}

describe("gold and focus token usage", () => {
  it("does not use accentGold or focus as a text color", () => {
    const hits = styleSources().flatMap((file) =>
      findGoldColorUses(file, fs.readFileSync(file, "utf8")).map((hit) => relativeHit(repoRoot, hit)),
    );
    expect(hits).toEqual([]);
  });

  it("uses focus only in the shared generated focus rule", () => {
    const hits = styleSources().flatMap((file) =>
      findFocusUses(file, fs.readFileSync(file, "utf8")).map((hit) => relativeHit(repoRoot, hit)),
    );
    expect(hits).toEqual([]);
  });

  it("catches quoted, hovered, multi-line, and aliased gold or focus uses", () => {
    const source = `
      const gold = colors.accentGold;
      const ring = colors.focus;
      const styles = {
        label: { color: "var(--color-accentGold)" },
        hover: { ":hover": { color: colors.accentGold } },
        wrap: {
          color:
            gold,
        },
        ring: { borderColor: ring },
      };
    `;
    expect(findGoldColorUses("fixture.ts", source).length).toBeGreaterThan(0);
    expect(findFocusUses("fixture.ts", source).length).toBeGreaterThan(0);
    expect(findGoldColorUses("fixture.css", "a { color: var(--color-accentGold); }").length).toBe(1);
    expect(findFocusUses("fixture.css", "a { outline-color: var(--color-focus); }").length).toBe(1);
  });

  it("does not hard-code hex, rgb(), or rgba() in shipped style sources", () => {
    const hits = shippedStyleSources().flatMap((file) => {
      const lines = fs.readFileSync(file, "utf8").split("\n");
      return lines.flatMap((line, index) =>
        colorLiteral.test(withoutAllowedLiterals(file, line))
          ? [`${path.relative(repoRoot, file)}:${index + 1}: ${line.trim()}`]
          : [],
      );
    });
    expect(hits).toEqual([]);
  });
});
