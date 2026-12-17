import { describe, expect, it } from "vitest";
import cases from "../../../infra/domain/amazon-cases.json";
import { isAmazonImageUrl, isAmazonUrl } from "../src/content/amazon";

describe("Amazon detection", () => {
  it.each(cases)("matches the shared case table for $url", (row) => {
    expect(isAmazonUrl(row.url)).toBe(row.amazon);
    expect(isAmazonImageUrl(row.url)).toBe(row.amazonImage);
  });
});
