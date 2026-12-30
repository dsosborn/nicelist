import { isAmazonImageUrl } from "./amazon.mjs";

const EMPTY = { title: null, price: null, color: null, size: null, variants: [], image: null, url: null };

function clean(value) {
  if (value == null) return "";
  return String(value).replace(/\s+/g, " ").trim();
}

function clip(value, max = 80) {
  const text = clean(value);
  if (!text) return null;
  return text.slice(0, max);
}

function cents(raw) {
  if (raw == null || raw === "") return null;
  const cleaned = String(raw).replace(/[^0-9.]/g, "");
  if (!cleaned) return null;
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num <= 0 || num > 100000) return null;
  return Math.round(num * 100);
}

function asList(value) {
  if (value == null) return [];
  return Array.isArray(value) ? value : [value];
}

function typeNames(node) {
  return asList(node && node["@type"]).map((item) => String(item).toLowerCase());
}

function isProduct(node) {
  return typeNames(node).some((name) => {
    const type = name.split("/").pop();
    return type === "product" || type === "productgroup";
  });
}

function textValue(value) {
  if (value == null) return null;
  if (typeof value === "string" || typeof value === "number") return clip(value);
  if (Array.isArray(value)) return textValue(value[0]);
  if (typeof value === "object") return textValue(value.name || value.value);
  return null;
}

function choiceOf(node) {
  if (!node || typeof node !== "object") return { color: null, size: null };
  return { color: textValue(node.color), size: textValue(node.size) };
}

function offerPrice(offers) {
  const offer = asList(offers)[0];
  if (!offer || typeof offer !== "object") return null;
  return cents(offer.price ?? offer.lowPrice ?? offer.highPrice);
}

function offerUrl(offers) {
  const offer = asList(offers)[0];
  if (!offer || typeof offer !== "object" || typeof offer.url !== "string") return "";
  return offer.url;
}

function linkedVariant(product, pageUrl) {
  let wanted = "";
  try {
    wanted = new URL(pageUrl || "").searchParams.get("variant") || "";
  } catch {
    wanted = "";
  }
  if (!wanted) return null;
  return asList(product.hasVariant).find((node) => offerUrl(node && node.offers).includes(wanted)) || null;
}

function httpsUrl(raw, pageUrl) {
  const text = clean(raw);
  if (!text) return null;
  try {
    let absolute = new URL(text, pageUrl || undefined);
    if (absolute.protocol === "http:") absolute = new URL(`https:${absolute.href.slice(5)}`);
    if (absolute.pathname.startsWith("//")) {
      absolute = new URL(`https:${absolute.pathname}${absolute.search}`);
    }
    const host = absolute.hostname.toLowerCase();
    if (
      absolute.protocol !== "https:" ||
      absolute.username ||
      absolute.password ||
      host === "localhost" ||
      host.endsWith(".localhost") ||
      host.endsWith(".local")
    ) {
      return null;
    }
    const href = absolute.href.slice(0, 2048);
    return isAmazonImageUrl(href) ? null : href;
  } catch {
    return null;
  }
}

function imageFrom(value, pageUrl) {
  if (!value) return null;
  if (typeof value === "string") return httpsUrl(value, pageUrl);
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = imageFrom(item, pageUrl);
      if (found) return found;
    }
    return null;
  }
  if (typeof value === "object") return httpsUrl(value.url || value.contentUrl, pageUrl);
  return null;
}

function openGraphImage(html, pageUrl) {
  const tags = String(html || "").match(/<meta\b[^>]*>/gi) || [];
  for (const tag of tags) {
    if (!/\b(?:property|name)\s*=\s*["']og:image["']/i.test(tag)) continue;
    const content = tag.match(/\bcontent\s*=\s*["']([^"']+)["']/i);
    if (content) return httpsUrl(content[1], pageUrl);
  }
  return null;
}

function collect(node, products) {
  if (!node) return;
  if (Array.isArray(node)) {
    node.forEach((item) => collect(item, products));
    return;
  }
  if (typeof node !== "object") return;
  if (typeof node === "string") return;
  if (isProduct(node)) products.push(node);
  if (node["@graph"]) collect(node["@graph"], products);
}

function jsonLdProducts(html) {
  const products = [];
  const pattern = /<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match = pattern.exec(html);
  while (match) {
    const raw = match[1].trim();
    try {
      let parsed = JSON.parse(raw);
      if (typeof parsed === "string") parsed = JSON.parse(parsed);
      collect(parsed, products);
    } catch {
      // A page can contain a broken script beside a valid product block.
    }
    match = pattern.exec(html);
  }
  return products;
}

export function detailsFromUrl(raw) {
  let url;
  try {
    url = new URL(raw);
  } catch {
    return { ...EMPTY, variants: [] };
  }
  const size = clip(
    url.searchParams.get("size") ||
      url.searchParams.get("selectedSize") ||
      url.searchParams.get("selected_size"),
  );
  const color = clip(
    url.searchParams.get("color") ||
      url.searchParams.get("colour") ||
      url.searchParams.get("selectedColor") ||
      url.searchParams.get("selected_color"),
  );
  const variants = size || color ? [{ color, size }] : [];
  return { title: null, price: null, color, size, variants, image: null };
}

function same(left, right) {
  if (!left || !right) return false;
  return left.toLowerCase() === right.toLowerCase();
}

export function parseProductHtml(html, pageUrl) {
  const fromUrl = detailsFromUrl(pageUrl || "");
  const product = jsonLdProducts(html || "")[0];
  if (!product) return { ...fromUrl, image: openGraphImage(html, pageUrl) };

  const variants = [];
  const seen = new Set();
  const push = (choice) => {
    if (!choice.color && !choice.size) return;
    const key = `${choice.color || ""}|${choice.size || ""}`.toLowerCase();
    if (seen.has(key) || variants.length >= 24) return;
    seen.add(key);
    variants.push(choice);
  };
  push(choiceOf(product));
  asList(product.hasVariant).forEach((node) => push(choiceOf(node)));

  const linked = linkedVariant(product, pageUrl);
  let selected = linked ? choiceOf(linked) : null;
  if (!selected || (!selected.color && !selected.size)) {
    selected = variants.find(
      (item) =>
        (!fromUrl.size || same(item.size, fromUrl.size)) &&
        (!fromUrl.color || same(item.color, fromUrl.color)) &&
        (fromUrl.size || fromUrl.color),
    );
  }
  if (!selected && variants.length === 1) selected = variants[0];

  const variantNode =
    linked ||
    asList(product.hasVariant).find((node) => {
      const choice = choiceOf(node);
      return selected && same(choice.size, selected.size) && same(choice.color, selected.color);
    });

  return {
    title: clip(product.name, 200),
    price: offerPrice(variantNode && variantNode.offers) ?? offerPrice(product.offers),
    color: (selected && selected.color) || fromUrl.color,
    size: (selected && selected.size) || fromUrl.size,
    variants: variants.length ? variants : fromUrl.variants,
    image:
      imageFrom(variantNode && variantNode.image, pageUrl) ||
      imageFrom(product.image, pageUrl) ||
      openGraphImage(html, pageUrl),
  };
}

export function emptyProduct() {
  return { title: null, price: null, color: null, size: null, variants: [], image: null, url: null };
}
