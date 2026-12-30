export type ProductChoice = {
  color: string | null;
  size: string | null;
};

export type ProductMeta = {
  title: string | null;
  price: number | null;
  color: string | null;
  size: string | null;
  variants: ProductChoice[];
  image: string | null;
  url?: string | null;
};

function clip(value: string | null) {
  const text = (value || "").replace(/\s+/g, " ").trim();
  return text ? text.slice(0, 80) : null;
}

export function detailsFromUrl(raw: string): ProductMeta {
  try {
    const url = new URL(raw);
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
    return {
      title: null,
      price: null,
      color,
      size,
      variants: size || color ? [{ color, size }] : [],
      image: null,
    };
  } catch {
    return { title: null, price: null, color: null, size: null, variants: [], image: null, url: null };
  }
}

export function mergeProduct(local: ProductMeta, remote: ProductMeta | null): ProductMeta {
  if (!remote) return local;
  return {
    title: remote.title || local.title,
    price: remote.price ?? local.price,
    color: remote.color || local.color,
    size: remote.size || local.size,
    variants: remote.variants.length ? remote.variants : local.variants,
    image: remote.image || local.image,
    url: remote.url || local.url || null,
  };
}

export function viewOnLabel(url: string) {
  try {
    const host = new URL(url).hostname.replace(/^www\./, "").toLowerCase();
    const known = ["amazon.", "amzn.", "smile.amazon."];
    if (known.some((name) => host.includes(name))) return "View on Amazon";
    const name = host.split(".")[0] || "page";
    return `View on ${name.charAt(0).toUpperCase()}${name.slice(1)}`;
  } catch {
    return "View on page";
  }
}

export function variantLine(gift: { color?: string | null; size?: string | null }) {
  return [gift.color, gift.size].filter(Boolean).join(" · ");
}
