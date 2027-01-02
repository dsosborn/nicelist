import { describe, expect, it } from "vitest";
import { contrastRatio, parseColor } from "./contrast";

describe("contrast parser", () => {
  it("throws on NaN and invalid hex instead of returning NaN", () => {
    expect(() => parseColor("#zzzzzz")).toThrow(/hex|invalid|unsupported/);
    expect(() => parseColor("#000; } body{")).toThrow(/hex|invalid|unsupported/);
    expect(() => contrastRatio("#zzzzzz", "#ffffff")).toThrow();
    expect(() => parseColor("rgba(foo, 0, 0, 1)")).toThrow(/unsupported|invalid/);
  });
});
