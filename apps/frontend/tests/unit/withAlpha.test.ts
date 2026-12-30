import { describe, expect, it } from "vitest";
import { withAlpha } from "../../src/ui/withAlpha";

describe("withAlpha", () => {
  it("applies alpha to a token without writing an rgba literal", () => {
    expect(withAlpha("var(--color-photoScrim)", 0.42)).toBe(
      "rgb(from var(--color-photoScrim) r g b / 0.42)",
    );
  });
});
