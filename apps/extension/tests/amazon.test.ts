import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import cases from "../../../infra/domain/amazon-cases.json";
import { isAmazonImageUrl, isAmazonUrl } from "../src/content/amazon";

describe("Amazon detection", () => {
  it.each(cases)("matches the shared case table for $url", (row) => {
    expect(isAmazonUrl(row.url)).toBe(row.amazon);
    expect(isAmazonImageUrl(row.url)).toBe(row.amazonImage);
  });
});

describe("extension audit", () => {
  const root = process.cwd();
  const files = [
    ...readdirSync(join(root, "src"), { recursive: true, encoding: "utf8" })
      .filter((name) => /\.(ts|tsx)$/.test(name))
      .map((name) => join(root, "src", name)),
    join(root, "manifest.json"),
  ];

  it("never adds an affiliate or associate tag to a link", () => {
    expect(files.length).toBeGreaterThan(5);
    for (const file of files) {
      expect(readFileSync(file, "utf8"), file).not.toMatch(/[?&]tag=|ascsubtag|linkCode|associate|affiliate/i);
    }
  });

  it("only reads Amazon through the detection list, never through its page markup", () => {
    for (const file of files.filter((name) => !name.endsWith("amazon.ts"))) {
      expect(readFileSync(file, "utf8"), file).not.toMatch(/productTitle|a-offscreen|corePrice|variation_|landingImage|media-amazon/);
    }
  });
});
