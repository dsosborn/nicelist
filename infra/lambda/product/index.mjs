import { lookup } from "node:dns/promises";
import { isAmazonUrl } from "./amazon.mjs";
import { lookupAmazonProduct } from "./amazonProvider.mjs";
import { emptyProduct, parseProductHtml } from "./productPage.mjs";

const MAX_BYTES = 3_000_000;
const MAX_REDIRECTS = 3;

function blockedHost(hostname) {
  const host = hostname.toLowerCase().replace(/\.+$/, "");
  if (!host) return true;
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local")) return true;
  if (host === "metadata.google.internal" || host === "metadata") return true;
  return false;
}

function looksLikeIp(hostname) {
  return hostname.includes(":") || /^\d+\.\d+\.\d+\.\d+$/.test(hostname);
}

function blockedAddress(address) {
  const ip = address.toLowerCase();
  if (ip === "::1" || ip === "::" || ip.startsWith("fe80:") || ip.startsWith("fc") || ip.startsWith("fd")) {
    return true;
  }
  if (ip.includes(":")) return false;
  const parts = ip.split(".").map((part) => Number(part));
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  return false;
}

export function publicUrl(raw) {
  let url;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  if (url.username || url.password) return null;
  if (blockedHost(url.hostname)) return null;
  if (looksLikeIp(url.hostname) && blockedAddress(url.hostname)) return null;
  return url;
}

async function readBody(response) {
  const reader = response.body && response.body.getReader ? response.body.getReader() : null;
  if (!reader) {
    const text = await response.text();
    return text.slice(0, MAX_BYTES);
  }
  const chunks = [];
  let total = 0;
  while (total < MAX_BYTES) {
    const step = await reader.read();
    if (step.done) break;
    total += step.value.byteLength;
    chunks.push(step.value);
  }
  reader.cancel().catch(() => {});
  return Buffer.concat(chunks.map((chunk) => Buffer.from(chunk))).subarray(0, MAX_BYTES).toString("utf8");
}

export async function fetchProduct(raw, fetchImpl = globalThis.fetch, lookupImpl = lookup) {
  let current = publicUrl(raw);
  if (!current) return emptyProduct();
  let amazon = false;
  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
      if (isAmazonUrl(current.href)) amazon = true;
      const records = await lookupImpl(current.hostname, { all: true, verbatim: true });
      if (!records.length || records.some((record) => blockedAddress(record.address))) {
        return emptyProduct();
      }
      const response = await fetchImpl(current, {
        redirect: "manual",
        headers: {
          accept: "text/html,application/xhtml+xml",
          "user-agent": "Nicelist/1.0 (product preview)",
        },
        signal: AbortSignal.timeout(5000),
      });
      if (response.status >= 300 && response.status < 400) {
        const next = publicUrl(new URL(response.headers.get("location") || "", current).href);
        if (!next) return emptyProduct();
        current = next;
        continue;
      }
      if (!response.ok) return emptyProduct();
      const type = response.headers.get("content-type") || "";
      if (type && !/html|xml|json/i.test(type)) return emptyProduct();
      const html = await readBody(response);
      const parsed = parseProductHtml(html, current.href);
      if (!amazon) return parsed;
      const { imageUrl, ...amazonData } = await lookupAmazonProduct(current.href);
      return { ...parsed, ...amazonData, image: imageUrl };
    }
  } catch {
    return emptyProduct();
  }
  return emptyProduct();
}

export const handler = async (event) => {
  try {
    return await fetchProduct(event && event.url);
  } catch (err) {
    console.error("product_read_failed", err && err.name ? err.name : "Error");
    return emptyProduct();
  }
};
