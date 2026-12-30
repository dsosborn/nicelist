// Amazon URL and CDN image detection, plus the one gift-URL canonicalizer.
//
// Resolvers do not inline this file. The product Lambda imports it, and the
// Lambdas and migration scripts use the same functions. apps/frontend/src/lib/amazon.ts
// and apps/extension/src/content/amazon.ts copy the detection helpers only, checked
// against infra/domain/amazon-cases.json.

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
const AMAZON_ASIN_MARKERS = ["/dp/", "/gp/product/", "/gp/aw/d/", "/exec/obidos/asin/", "/o/asin/", "/gp/offer-listing/"];

function amazonIsAsin(value) {
  if (!value || String(value).length !== 10) return false;
  const upper = String(value).toUpperCase();
  return [...upper].every((ch) => AMAZON_ASIN_ALPHABET.includes(ch));
}

function rawAuthority(text) {
  const scheme = text.startsWith("https://") ? 8 : text.startsWith("http://") ? 7 : 0;
  if (!scheme) return "";
  const rest = text.slice(scheme);
  const cut = rest.search(/[/?#]/);
  return cut === -1 ? rest : rest.slice(0, cut);
}

function rawHostIsAscii(text) {
  const authority = rawAuthority(text);
  if (!authority || authority.includes("@") || authority.includes("\\")) return false;
  const host = authority.split(":")[0];
  if (!host || host.startsWith(".") || host.endsWith(".") || host.includes("..")) return false;
  return [...host].every((ch) => {
    const code = ch.charCodeAt(0);
    return (code >= 48 && code <= 57) || (code >= 65 && code <= 90) || (code >= 97 && code <= 122) || ch === "." || ch === "-";
  });
}

// Strict gift URL parse. The raw string is checked before WHATWG URL so a
// fullwidth or soft-hyphen host cannot be normalized into an ASCII name.
function parseGiftUrl(raw) {
  if (raw === undefined || raw === null) return null;
  const text = String(raw).trim();
  if (!text || text.includes("\\") || [...text].some((ch) => ch.charCodeAt(0) < 32 || ch.charCodeAt(0) > 126)) return null;
  if (!text.startsWith("https://") && !text.startsWith("http://")) return null;
  if (!rawHostIsAscii(text)) return null;
  let parsed;
  try {
    parsed = new URL(text);
  } catch {
    return null;
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
  if (parsed.username || parsed.password) return null;
  if (parsed.port && parsed.port !== "80" && parsed.port !== "443") return null;
  if (!parsed.hostname || parsed.hostname.includes(":")) return null;
  let path = parsed.pathname || "/";
  let query = parsed.search ? parsed.search.slice(1) : "";
  try {
    path = decodeURIComponent(path);
    query = decodeURIComponent(query);
  } catch {
    return null;
  }
  return { href: text, host: parsed.hostname.toLowerCase(), path, query };
}

function amazonQueryHasUrl(query) {
  return String(query || "")
    .split("&")
    .some((part) => {
      const key = part.split("=")[0].toLowerCase();
      return key === "url";
    });
}

function amazonWrapperPath(path) {
  const lower = String(path || "").toLowerCase();
  return lower.includes("/sspa/click") || lower.includes("/gp/r.html") || lower.includes("/gp/redirect");
}

function amazonAsinFromPath(path) {
  const lower = String(path || "").toLowerCase();
  for (const marker of AMAZON_ASIN_MARKERS) {
    const at = lower.indexOf(marker);
    if (at === -1) continue;
    const rest = String(path).slice(at + marker.length).split("/")[0];
    if (amazonIsAsin(rest)) return rest.toUpperCase();
  }
  return "";
}

function amazonProductUrl(raw) {
  const parsed = parseGiftUrl(raw);
  if (!parsed || !amazonHostMatches(parsed.host, AMAZON_RETAIL_DOMAINS)) return null;
  if (amazonWrapperPath(parsed.path) || amazonQueryHasUrl(parsed.query)) return null;
  const asin = amazonAsinFromPath(parsed.path);
  return asin ? "https://" + parsed.host + "/dp/" + asin : null;
}

function canonicalAmazonUrl(raw) {
  return amazonProductUrl(raw);
}

function clientGiftUrl(raw) {
  if (!raw) return null;
  return amazonProductUrl(raw) || raw;
}

function amazonHopAllowed(raw) {
  const parsed = parseGiftUrl(raw);
  if (!parsed) return false;
  return amazonHostMatches(parsed.host, AMAZON_RETAIL_DOMAINS) || amazonHostMatches(parsed.host, AMAZON_SHORT_DOMAINS);
}

function isAmazonProduct(url) {
  return !!amazonProductUrl(url);
}

export {
  amazonHostOf,
  isAmazonUrl,
  isAmazonImageUrl,
  isAmazonShortUrl,
  isAmazonProduct,
  parseGiftUrl,
  canonicalAmazonUrl,
  amazonProductUrl,
  clientGiftUrl,
  amazonHopAllowed,
};
