import { describe, expect, it } from "vitest";
import { heroPhotoImage } from "../../src/app/heroPhoto";
import { withAlpha } from "../../src/ui/withAlpha";

describe("withAlpha", () => {
  it("resolves a token hex to plain rgba", () => {
    expect(withAlpha("#1c1410", 0.42)).toBe("rgba(28, 20, 16, 0.42)");
  });

  it("builds the hero background without relative color or color-mix", () => {
    expect(heroPhotoImage).toContain("rgba(28, 20, 16, 0.42)");
    expect(heroPhotoImage).toContain("rgba(28, 20, 16, 0.12)");
    expect(heroPhotoImage).toContain("rgba(28, 20, 16, 0)");
    expect(heroPhotoImage).not.toContain("from var(");
    expect(heroPhotoImage).not.toContain("color-mix");
    expect(heroPhotoImage).not.toContain("rgb(from");
  });
});
