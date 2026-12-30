import { lookup } from "node:dns/promises";
import {
  amazonHopAllowed,
  amazonProductUrl,
  isAmazonShortUrl,
  isAmazonUrl,
  parseGiftUrl,
} from "./amazon.mjs";
import { lookupAmazonProduct } from "./amazonProvider.mjs";
import { emptyProduct, parseProductHtml } from "./productPage.mjs";
import { parsePublicUrl, readLimited, sendPublic } from "./net.mjs";

const MAX_BYTES = 3_000_000;
const SHORT_LINK_ERROR = "Paste the Amazon product page link, not a short link.";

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
    if (!opened) return { ...emptyProduct(), amazon: isAmazonUrl(raw) || isAmazonShortUrl(raw) };
    const resolved = amazonProductUrl(opened.url.href);
    const type = opened.response.headers.get("content-type") || "";
    if (type && !/html|xml|json/i.test(type)) return { ...emptyProduct(), url: resolved, amazon };
    const bytes = await readLimited(opened.response, MAX_BYTES);
    if (!bytes) return { ...emptyProduct(), url: resolved, amazon };
    const parsed = parseProductHtml(bytes.subarray(0, MAX_BYTES).toString("utf8"), opened.url.href);
    if (!amazon) return { ...parsed, url: resolved, amazon: false };
    const { imageUrl, ...amazonData } = await lookupAmazonProduct(opened.url.href);
    return { ...parsed, ...amazonData, image: imageUrl, url: resolved, amazon: true };
  } catch {
    return { ...emptyProduct(), amazon: isAmazonUrl(raw) || isAmazonShortUrl(raw) };
  }
}

export async function resolveGiftUrl(raw, { resolveShort = true, fetchImpl, lookupImpl } = {}) {
  const text = raw === undefined || raw === null ? "" : String(raw).trim();
  if (!text) return { url: null, amazon: false, error: null };
  if (!parseGiftUrl(text)) return { url: null, amazon: false, error: "Link is invalid." };
  const amazon = isAmazonUrl(text);
  if (!amazon) return { url: text, amazon: false, error: null };
  if (isAmazonShortUrl(text)) {
    if (!resolveShort) return { url: text, amazon: true, error: null };
    const page = await fetchProduct(text, fetchImpl, lookupImpl);
    const canonical = page && page.url ? amazonProductUrl(page.url) || page.url : null;
    if (!canonical || !amazonProductUrl(canonical)) {
      return { url: null, amazon: true, error: "That Amazon short link could not be opened. Paste the product page link instead." };
    }
    return { url: amazonProductUrl(canonical), amazon: true, error: null };
  }
  const canonical = amazonProductUrl(text);
  if (!canonical) return { url: null, amazon: true, error: SHORT_LINK_ERROR };
  return { url: canonical, amazon: true, error: null };
}

export async function canonicalGiftUrls(urls, fetchImpl = globalThis.fetch, lookupImpl = lookup) {
  const items = [];
  for (const url of urls || []) {
    const resolved = await resolveGiftUrl(url, { resolveShort: true, fetchImpl, lookupImpl });
    items.push({
      from: url,
      url: resolved.error ? url : resolved.url || url,
      amazon: !!resolved.amazon || isAmazonUrl(url),
    });
  }
  return { items };
}

export const handler = async (event) => {
  try {
    if (event && event.action === "canonicalUrls") return await canonicalGiftUrls(event.urls);
    if (event && (event.action === "resolveGift" || event.action === "resolve")) {
      return await resolveGiftUrl(event.url, { resolveShort: event.resolveShort !== false });
    }
    return await fetchProduct(event && event.url);
  } catch (err) {
    console.error("product_read_failed", err && err.name ? err.name : "Error");
    if (event && (event.action === "canonicalUrls" || event.action === "resolveGift" || event.action === "resolve")) {
      return event.action === "canonicalUrls" ? { items: [] } : { url: null, amazon: false, error: SHORT_LINK_ERROR };
    }
    return emptyProduct();
  }
};
