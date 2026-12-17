import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

function code(file: string) {
  return readFileSync(file, "utf8")
    .split("\n")
    .filter((line) => !line.startsWith("//"))
    .join("\n")
    .trim();
}

describe("extension brand assets", () => {
  it("keeps popup tokens aligned with nicelist.co", () => {
    expect(code("src/popup/tokens.stylex.ts")).toBe(
      code("../frontend/src/ui/tokens.stylex.ts"),
    );
  });

  it("does not emit StyleX debug class names", () => {
    const source = readFileSync("vite.stylex.mjs", "utf8");
    expect(source).toMatch(/dev:\s*false/);
    expect(source).toMatch(/test:\s*false/);
    expect(source).not.toMatch(/dev:\s*true/);
    expect(source).not.toMatch(/test:\s*true/);
  });

  it("points the manifest at square interim icons", () => {
    const manifest = JSON.parse(readFileSync("manifest.json", "utf8"));
    for (const size of [16, 32, 48, 128]) {
      const rel = `icons/icon-${size}.png`;
      expect(manifest.icons[String(size)]).toBe(rel);
      expect(manifest.action.default_icon[String(size)]).toBe(rel);
      const buf = readFileSync(`public/${rel}`);
      expect(buf.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
      expect(buf.readUInt32BE(16)).toBe(size);
      expect(buf.readUInt32BE(20)).toBe(size);
    }
  });
});
