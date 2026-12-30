import { lookup } from "node:dns/promises";
import { amazonHopAllowed, amazonProductUrl, isAmazonShortUrl, isAmazonUrl } from "./amazon.mjs";
import { lookupAmazonProduct } from "./amazonProvider.mjs";
import { emptyProduct, parseProductHtml } from "./productPage.mjs";
import { parsePublicUrl, readLimited, sendPublic } from "./net.mjs";

const MAX_BYTES = 3_000_000;

export function publicUrl(raw) {
  return parsePublicUrl(raw, ["https:"]);
}

export async function fetchProduct(raw, fetchImpl = globalThis.fetch, lookupImpl = lookup) {
  let amazon = false;
  try {
    const short = isAmazonShortUrl(raw);
    const opened = await sendPublic(raw, {
      schemes: short ? ["http:", "https:"] : ["https:"],
      webPorts: short,
      headers: {
        accept: "text/html,application/xhtml+xml",
        "user-agent": "Nicelist/1.0 (product preview)",
      },
      fetchImpl,
      lookupImpl,
      allowHost: short ? amazonHopAllowed : undefined,
      onUrl(url) {
        if (isAmazonUrl(url.href)) amazon = true;
      },
    });
    if (!opened) return emptyProduct();
    const resolved = amazonProductUrl(opened.url.href);
    const type = opened.response.headers.get("content-type") || "";
    if (type && !/html|xml|json/i.test(type)) return { ...emptyProduct(), url: resolved };
    const bytes = await readLimited(opened.response, MAX_BYTES);
    if (!bytes) return { ...emptyProduct(), url: resolved };
    const parsed = parseProductHtml(bytes.subarray(0, MAX_BYTES).toString("utf8"), opened.url.href);
    if (!amazon) return { ...parsed, url: resolved };
    const { imageUrl, ...amazonData } = await lookupAmazonProduct(opened.url.href);
    return { ...parsed, ...amazonData, image: imageUrl, url: resolved };
  } catch {
    return emptyProduct();
  }
}

export const handler = async (event) => {
  try {
    return await fetchProduct(event && event.url);
  } catch (err) {
    console.error("product_read_failed", err && err.name ? err.name : "Error");
    return emptyProduct();
  }
};
