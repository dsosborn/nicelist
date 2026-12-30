// Amazon URL and CDN image detection.
//
// This file is inlined into AppSync JS resolvers by infra/scripts/bundle-resolvers.mjs, so it
// follows the same rules as infra/domain/rules.mjs: top-level `const` and `function` chunks only,
// no regex, no `new URL`, no try/catch, no `while` and no C-style `for`. The Lambdas import it
// directly; apps/frontend/src/lib/amazon.ts and apps/extension/src/content/amazon.ts are copies,
// checked against infra/domain/amazon-cases.json.

const AMAZON_RETAIL_DOMAINS = [
  "amazon.com",
  "amazon.ca",
  "amazon.com.mx",
  "amazon.com.br",
  "amazon.co.uk",
  "amazon.de",
  "amazon.fr",
  "amazon.it",
  "amazon.es",
  "amazon.nl",
  "amazon.se",
  "amazon.pl",
  "amazon.com.be",
  "amazon.com.tr",
  "amazon.ae",
  "amazon.sa",
  "amazon.eg",
  "amazon.in",
  "amazon.co.jp",
  "amazon.sg",
  "amazon.com.au",
  "amazon.cn",
  "amazon.ie",
  "amazon.co.za",
];

const AMAZON_SHORT_DOMAINS = ["amzn.to", "amzn.com", "amzn.eu", "amzn.asia", "a.co"];

const AMAZON_IMAGE_DOMAINS = [
  "media-amazon.com",
  "ssl-images-amazon.com",
  "images-amazon.com",
  "amazon-adsystem.com",
];

function amazonCutAt(text, chars) {
  return chars.split("").reduce((cut, ch) => {
    const at = text.indexOf(ch);
    if (at === -1) return cut;
    return cut === -1 || at < cut ? at : cut;
  }, -1);
}

const AMAZON_ASCII = " !\"#$%&'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~";
const AMAZON_HEX = "0123456789abcdef";

function amazonUnescape(text) {
  return text.split("%").reduce((out, part, index) => {
    if (index === 0) return part;
    const high = AMAZON_HEX.indexOf(part.charAt(0));
    const low = AMAZON_HEX.indexOf(part.charAt(1));
    const code = high * 16 + low;
    if (part.length < 2 || high === -1 || low === -1 || code < 32 || code > 126) {
      return out + "%" + part;
    }
    return out + AMAZON_ASCII.charAt(code - 32).toLowerCase() + part.substring(2);
  }, "");
}

function amazonSimplify(raw) {
  const stripped = ["\t", "\n", "\r"].reduce((text, ch) => text.split(ch).join(""), "" + raw);
  return ["\u3002", "\uff0e", "\uff61"].reduce((text, ch) => text.split(ch).join("."), stripped);
}

function amazonHostOf(raw) {
  if (raw === undefined || raw === null) return "";
  let text = amazonSimplify(raw).trim().toLowerCase();
  const scheme = text.indexOf("://");
  const firstCut = amazonCutAt(text, "/?#\\");
  if (scheme !== -1 && (firstCut === -1 || scheme < firstCut)) {
    text = text.substring(scheme + 3);
  } else if (text.indexOf("//") === 0) {
    text = text.substring(2);
  }
  const cut = amazonCutAt(text, "/?#\\");
  let host = cut === -1 ? text : text.substring(0, cut);
  const at = host.lastIndexOf("@");
  if (at !== -1) host = host.substring(at + 1);
  const colon = host.indexOf(":");
  if (colon !== -1) host = host.substring(0, colon);
  host = amazonUnescape(host);
  const end = host.split("").reduce((last, ch, index) => (ch === "." ? last : index + 1), 0);
  return host.substring(0, end);
}

function amazonHostMatches(host, domains) {
  if (!host) return false;
  return domains.some(
    (domain) =>
      host === domain ||
      (host.length > domain.length &&
        host.substring(host.length - domain.length - 1) === "." + domain),
  );
}

function isAmazonUrl(raw) {
  const host = amazonHostOf(raw);
  return (
    amazonHostMatches(host, AMAZON_RETAIL_DOMAINS) || amazonHostMatches(host, AMAZON_SHORT_DOMAINS)
  );
}

function isAmazonImageUrl(raw) {
  const host = amazonHostOf(raw);
  return amazonHostMatches(host, AMAZON_IMAGE_DOMAINS) || amazonHostMatches(host, AMAZON_RETAIL_DOMAINS);
}

function isAmazonShortUrl(raw) {
  return amazonHostMatches(amazonHostOf(raw), AMAZON_SHORT_DOMAINS);
}

const AMAZON_ASIN_ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const AMAZON_ASIN_MARKERS = [
  "/dp/",
  "/gp/product/",
  "/gp/aw/d/",
  "/exec/obidos/asin/",
  "/o/asin/",
  "/gp/offer-listing/",
];
const AMAZON_TRACKING_KEYS = [
  "tag",
  "ascsubtag",
  "linkcode",
  "linkid",
  "ref",
  "psc",
  "th",
  "smid",
  "_encoding",
  "camp",
  "qid",
  "sr",
  "keywords",
];

function amazonIsAsin(value) {
  if (!value || ("" + value).length !== 10) return false;
  const upper = ("" + value).toUpperCase();
  return upper.split("").every((ch) => AMAZON_ASIN_ALPHABET.indexOf(ch) !== -1);
}

function amazonWithoutHash(raw) {
  const text = amazonSimplify(raw).trim();
  const hash = text.indexOf("#");
  return hash === -1 ? text : text.substring(0, hash);
}

function amazonPathOf(raw) {
  let text = amazonWithoutHash(raw);
  const query = text.indexOf("?");
  if (query !== -1) text = text.substring(0, query);
  const scheme = text.toLowerCase().indexOf("://");
  const firstCut = amazonCutAt(text, "/\\");
  if (scheme !== -1 && (firstCut === -1 || scheme < firstCut)) text = text.substring(scheme + 3);
  else if (text.indexOf("//") === 0) text = text.substring(2);
  const cut = amazonCutAt(text, "/\\");
  return cut === -1 ? "" : text.substring(cut);
}

function amazonQueryOf(raw) {
  const text = amazonWithoutHash(raw);
  const query = text.indexOf("?");
  return query === -1 ? "" : text.substring(query + 1);
}

function amazonAsinFromPath(path) {
  const lower = ("" + path).toLowerCase();
  return AMAZON_ASIN_MARKERS.reduce((found, marker) => {
    if (found) return found;
    const at = lower.indexOf(marker);
    if (at === -1) return "";
    let rest = path.substring(at + marker.length);
    const cut = amazonCutAt(rest, "/");
    if (cut !== -1) rest = rest.substring(0, cut);
    return amazonIsAsin(rest) ? rest.toUpperCase() : "";
  }, "");
}

function amazonTrackingKey(key) {
  const lower = ("" + key).toLowerCase();
  if (AMAZON_TRACKING_KEYS.some((item) => item === lower)) return true;
  if (lower.indexOf("ref_") === 0) return true;
  if (lower.indexOf("pd_rd_") === 0) return true;
  if (lower.indexOf("pf_rd_") === 0) return true;
  if (lower.indexOf("creative") === 0) return true;
  return false;
}

function amazonKeptQuery(query) {
  if (!query) return "";
  return query.split("&").reduce((acc, part) => {
    if (!part) return acc;
    const eq = part.indexOf("=");
    const key = eq === -1 ? part : part.substring(0, eq);
    if (amazonTrackingKey(key)) return acc;
    return acc ? acc + "&" + part : part;
  }, "");
}

// Stored Amazon gift links keep the shop host and, when the path names a product, the /dp/ASIN
// form. Third-party affiliate and tracking parameters never stay on the saved URL. Short links
// stay unresolved here; the product Lambda follows them with the existing SSRF guard.
function canonicalAmazonUrl(raw) {
  if (raw === undefined || raw === null) return raw;
  const text = ("" + raw).trim();
  if (!text || !isAmazonUrl(text)) return text;
  const host = amazonHostOf(text);
  const path = amazonPathOf(text);
  const asin = amazonAsinFromPath(path);
  if (asin && amazonHostMatches(host, AMAZON_RETAIL_DOMAINS)) {
    return "https://" + host + "/dp/" + asin;
  }
  const kept = amazonKeptQuery(amazonQueryOf(text));
  return "https://" + host + path + (kept ? "?" + kept : "");
}

function amazonProductUrl(raw) {
  if (!raw || isAmazonShortUrl(raw) || !isAmazonUrl(raw)) return null;
  const canonical = canonicalAmazonUrl(raw);
  return amazonAsinFromPath(amazonPathOf(canonical)) ? canonical : null;
}

export {
  amazonHostOf,
  isAmazonUrl,
  isAmazonImageUrl,
  isAmazonShortUrl,
  canonicalAmazonUrl,
  amazonProductUrl,
};
