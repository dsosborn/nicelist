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
  {
    file: path.join(frontendRoot, "src/ui/avatars.tsx"),
    literals: [
      "#e2b657",
      "#a67c2d",
      "#fff6e8",
      "#f3e2c4",
      "#d4524a",
      "#6e2430",
      "#b4333a",
      "#143528",
      "#3e9a5c",
      "#1f5c38",
      "#2f7d4a",
      "#f0d48a",
      "#c4a574",
      "#4a2c22",
      "#f6c453",
      "#3a1d28",
      "#4a3024",
      "#6b4226",
      "#1e3a46",
      "#fff1c4",
    ],
  },
  {
    file: path.join(repoRoot, "apps/extension/src/popup/marks.tsx"),
    literals: ["#6e2430", "#e2b657", "#a67c2d", "#fff6e8", "#f3e2c4", "#f0d48a"],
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
  return styleSources().filter((file) => file !== rgbaHelper);
}

export function literalHits(file: string, source: string) {
  return source.split("\n").flatMap((line, index) =>
    colorLiteral.test(withoutAllowedLiterals(file, line))
      ? [`${path.relative(repoRoot, file)}:${index + 1}: ${line.trim()}`]
      : [],
  );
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
    const hits = shippedStyleSources().flatMap((file) =>
      literalHits(file, fs.readFileSync(file, "utf8")),
    );
    expect(hits).toEqual([]);
  });

  it("fails when avatars.tsx gains a new hex literal", () => {
    const file = path.join(frontendRoot, "src/ui/avatars.tsx");
    const source = `${fs.readFileSync(file, "utf8")}\nconst extra = "#abcdef";\n`;
    expect(literalHits(file, source).some((hit) => hit.includes("#abcdef"))).toBe(true);
  });
});
