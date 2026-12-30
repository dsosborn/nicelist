import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { cssValue } from "../../scripts/generate-tokens.mjs";
import { contrastRatio, parseColor } from "./contrast";

const tokensDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../src/ui/tokens");
const light = JSON.parse(fs.readFileSync(path.join(tokensDir, "nicelist.tokens.json"), "utf8"));
const dark = JSON.parse(fs.readFileSync(path.join(tokensDir, "nicelist.dark.tokens.json"), "utf8"));

const TEXT_PAIRS: [string, string][] = [
  ["foreground", "background"],
  ["foreground", "canvasCream"],
  ["foreground", "surface"],
  ["foreground", "surfaceSubtle"],
  ["muted", "background"],
  ["muted", "canvasCream"],
  ["muted", "surface"],
  ["muted", "surfaceSubtle"],
  ["accent", "background"],
  ["accent", "canvasCream"],
  ["accent", "surface"],
  ["accent", "surfaceSubtle"],
  ["link", "background"],
  ["link", "surface"],
  ["solidFg", "solidBg"],
  ["error", "background"],
  ["error", "surface"],
  ["error", "errorBg"],
  ["statusOpen", "surface"],
  ["statusOpen", "statusOpenBg"],
  ["statusTaken", "surface"],
  ["statusTaken", "statusTakenBg"],
  ["statusBought", "surface"],
  ["statusBought", "statusBoughtBg"],
  ["accentGoldFg", "accentGold"],
];

function themeColor(theme: "light" | "dark", name: string) {
  const source = theme === "light" ? light.color[name] : dark.color[name];
  if (!source) throw new Error(`missing ${theme} color ${name}`);
  return cssValue(source);
}

describe("token contrast", () => {
  for (const theme of ["light", "dark"] as const) {
    it(`meets WCAG AA for every ${theme} text/background pair in use`, () => {
      const failures: string[] = [];
      for (const [fg, bg] of TEXT_PAIRS) {
        const ratio = contrastRatio(themeColor(theme, fg), themeColor(theme, bg), themeColor(theme, "background"));
        if (ratio < 4.5) {
          failures.push(`${theme} ${fg} on ${bg}: ${ratio.toFixed(2)}:1`);
        }
      }
      expect(failures).toEqual([]);
    });

    it(`keeps the ${theme} focus ring at 3:1 against its halo`, () => {
      const ratio = contrastRatio(themeColor(theme, "focus"), themeColor(theme, "focusHalo"));
      expect(ratio).toBeGreaterThanOrEqual(3);
    });

    it(`meets WCAG AA for ${theme} text on glassFillStrong over black and white`, () => {
      const failures: string[] = [];
      for (const fg of ["foreground", "accent", "statusTaken"]) {
        for (const behind of ["#000000", "#ffffff"]) {
          const ratio = contrastRatio(
            themeColor(theme, fg),
            themeColor(theme, "glassFillStrong"),
            behind,
          );
          if (ratio < 4.5) {
            failures.push(
              `${theme} ${fg} on glassFillStrong over ${behind}: ${ratio.toFixed(2)}:1`,
            );
          }
        }
      }
      expect(failures).toEqual([]);
    });
  }

  for (const theme of ["light", "dark"] as const) {
    it(`meets WCAG AA for ${theme} text on the photo scrim`, () => {
      const onPhoto = themeColor(theme, "onPhoto");
      const fallback = themeColor(theme, "photoFallback");
      const scrim = parseColor(themeColor(theme, "photoScrim"));
      const scrimAtStop = `rgba(${scrim.r}, ${scrim.g}, ${scrim.b}, 0.42)`;
      expect(contrastRatio(onPhoto, fallback)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(onPhoto, scrimAtStop, fallback)).toBeGreaterThanOrEqual(4.5);
      const overWhite = contrastRatio(onPhoto, scrimAtStop, "#ffffff");
      console.log(`${theme} onPhoto over photoScrim 0.42 on white: ${overWhite.toFixed(4)}:1`);
    });
  }

  it("keeps antique gold fill-only with espresso text", () => {
    expect(themeColor("light", "accentGold").toLowerCase()).toBe("#c6953d");
    expect(contrastRatio(themeColor("light", "accentGoldFg"), themeColor("light", "accentGold"))).toBeGreaterThanOrEqual(
      4.5,
    );
    expect(contrastRatio(themeColor("light", "accentGold"), themeColor("light", "background"))).toBeLessThan(4.5);
  });
});
