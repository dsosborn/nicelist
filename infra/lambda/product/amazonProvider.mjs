// The one seam for Amazon product data from the Creators API (the PA-API 5 replacement).
//
// It is off. While AMAZON_CREATORS_API_ENABLED is false, lookupAmazonProduct returns no price and no
// image, so no Amazon price or image reaches a gift. Turning it on also needs a Creators API client passed
// as `fetchProduct`, and the resolver gates in invokePreview.js and invokeProduct.js, which still
// drop every Amazon price and image.
//
// The Creators API terms are enforced here so a client cannot skip them:
//   - non-image data is cached for at most 24 hours; anything older is dropped,
//   - a price carries `priceAsOf`, and past an hour it must be shown with that time,
//   - an image is Amazon's own URL with an `imageExpiresAt` of at most 24 hours. It is never copied
//     to S3, and once it expires the gift goes back to the placeholder.
//
// A `fetchProduct(url)` client returns { price, priceAsOf, imageUrl, imageExpiresAt, fetchedAt }
// with the dates as ISO strings and the price in cents, or null when Amazon has nothing.
// lookupAmazonProduct always returns { price, priceAsOf, imageUrl, imageExpiresAt }, all null when
// there is nothing fresh to show.

export const AMAZON_CREATORS_API_ENABLED = false;
export const AMAZON_CACHE_MAX_AGE_MS = 24 * 60 * 60 * 1000;
export const AMAZON_PRICE_AS_OF_AFTER_MS = 60 * 60 * 1000;

const NO_AMAZON_DATA = { price: null, priceAsOf: null, imageUrl: null, imageExpiresAt: null };

export function amazonPriceNeedsAsOf(priceAsOf, refreshIntervalMs = 0, now = Date.now()) {
  return (
    refreshIntervalMs > AMAZON_PRICE_AS_OF_AFTER_MS ||
    now - Date.parse(priceAsOf) > AMAZON_PRICE_AS_OF_AFTER_MS
  );
}

export function freshAmazonProduct(product, now = Date.now()) {
  const fetchedAt = Date.parse(product && product.fetchedAt);
  const cacheEndsAt = fetchedAt + AMAZON_CACHE_MAX_AGE_MS;
  if (!(cacheEndsAt > now)) return NO_AMAZON_DATA;
  const priced = typeof product.price === "number" && Number.isFinite(Date.parse(product.priceAsOf));
  const imageEndsAt = Math.min(Date.parse(product.imageExpiresAt), cacheEndsAt);
  const imaged = Boolean(product.imageUrl) && imageEndsAt > now;
  return {
    price: priced ? product.price : null,
    priceAsOf: priced ? product.priceAsOf : null,
    imageUrl: imaged ? product.imageUrl : null,
    imageExpiresAt: imaged ? new Date(imageEndsAt).toISOString() : null,
  };
}

export async function lookupAmazonProduct(
  url,
  { enabled = AMAZON_CREATORS_API_ENABLED, fetchProduct, now = Date.now() } = {},
) {
  if (!enabled || !fetchProduct) return NO_AMAZON_DATA;
  return freshAmazonProduct(await fetchProduct(url), now);
}
