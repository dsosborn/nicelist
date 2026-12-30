import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { amazonProductUrl, isAmazonImageUrl, isAmazonUrl } from "./product/amazon.mjs";
import { lookupAmazonProduct } from "./product/amazonProvider.mjs";
import { emptyPreview, parseProductHtml } from "./product-page.mjs";
import { readLimited, sendPublic } from "./product/net.mjs";
import { MAX_IMAGE_BYTES, rasterImage } from "./raster.mjs";

const s3 = new S3Client({});
const MAX_PAGE_BYTES = 500_000;

function openPublic(raw, deps = {}) {
  return sendPublic(raw, {
    schemes: ["http:", "https:"],
    webPorts: true,
    headers: { "user-agent": "Nicelist/1.0" },
    fetchImpl: deps.fetchImpl,
    lookupImpl: deps.lookupImpl,
  });
}

async function storeImage(imageUrl, deps) {
  const bucket = process.env.IMAGE_BUCKET || "";
  const base = process.env.IMAGE_BASE_URL || "";
  if (!bucket || !base || !imageUrl) return null;
  const opened = await openPublic(imageUrl, deps);
  if (!opened) return null;
  const bytes = await readLimited(opened.response, MAX_IMAGE_BYTES);
  const image = rasterImage(opened.response.headers.get("content-type"), bytes);
  if (!image) return null;
  const key = `gifts/${crypto.randomUUID()}.${image.extension}`;
  await s3.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: bytes,
      ContentType: image.contentType,
    }),
  );
  return `${base.replace(/\/$/, "")}/${key}`;
}

export async function previewEvent(event, deps = {}) {
  if (event && event.action === "copy") {
    if (isAmazonImageUrl(event.url) || isAmazonUrl(event.pageUrl)) return { imageUrl: null };
    try {
      return { imageUrl: await storeImage(String(event.url || ""), deps) };
    } catch {
      return { imageUrl: null };
    }
  }
  const url = String((event && event.url) || "");
  if (!url || url.length > 2048) return emptyPreview();
  let opened;
  try {
    opened = await openPublic(url, deps);
  } catch {
    return emptyPreview();
  }
  if (!opened) return emptyPreview();
  const bytes = await readLimited(opened.response, MAX_PAGE_BYTES);
  const html = bytes ? bytes.subarray(0, MAX_PAGE_BYTES).toString("utf8") : "";
  const pageUrl = opened.url.href;
  const parsed = parseProductHtml(html, pageUrl);
  const resolved = amazonProductUrl(pageUrl);
  if (isAmazonUrl(pageUrl)) {
    return { ...parsed, ...(await lookupAmazonProduct(pageUrl)), url: resolved, amazon: true };
  }
  if (parsed.imageUrl && !isAmazonImageUrl(parsed.imageUrl)) {
    try {
      parsed.imageUrl = await storeImage(parsed.imageUrl, deps);
    } catch {
      parsed.imageUrl = null;
    }
  } else {
    parsed.imageUrl = null;
  }
  return { ...parsed, url: resolved, amazon: false };
}

export async function handler(event) {
  return previewEvent(event);
}
