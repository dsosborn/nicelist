// Amazon URL and CDN image detection.
//
// This file is inlined into AppSync JS resolvers by infra/scripts/bundle-resolvers.mjs, so it
// follows the same rules as infra/domain/rules.mjs: top-level `const` and `function` chunks only,
// no regex, no `new URL`, no try/catch, no `while` and no C-style `for`. The Lambdas import it
// directly; apps/frontend/src/lib/amazon.ts and apps/extension/src/content/amazon.ts are copies,
// checked against infra/domain/amazon-cases.json.

const AMAZON_RETAIL_DOMAINS = "amazon.com amazon.ca amazon.com.mx amazon.com.br amazon.co.uk amazon.de amazon.fr amazon.it amazon.es amazon.nl amazon.se amazon.pl amazon.com.be amazon.com.tr amazon.ae amazon.sa amazon.eg amazon.in amazon.co.jp amazon.sg amazon.com.au amazon.cn amazon.ie amazon.co.za".split(" ");

const AMAZON_SHORT_DOMAINS = "amzn.to amzn.com amzn.eu amzn.asia a.co".split(" ");

const AMAZON_IMAGE_DOMAINS = "media-amazon.com ssl-images-amazon.com images-amazon.com amazon-adsystem.com".split(" ");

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
const AMAZON_ASIN_MARKERS = "/dp/ /gp/product/ /gp/aw/d/ /exec/obidos/asin/ /o/asin/ /gp/offer-listing/".split(" ");
const AMAZON_HOST_CHARS = "abcdefghijklmnopqrstuvwxyz0123456789.-";

function amazonIsAsin(value) {
  if (!value || ("" + value).length !== 10) return false;
  const upper = ("" + value).toUpperCase();
  return upper.split("").every((ch) => AMAZON_ASIN_ALPHABET.indexOf(ch) !== -1);
}

function amazonDecode(text) {
  return [1, 2, 3].reduce((value) => amazonUnescape(value), "" + text);
}

// AppSync cannot try/catch or use WHATWG URL, so the raw string is checked, then split.
// Node tests compare accepted URLs with WHATWG URL.
function parseGiftUrl(raw) {
  if (raw === undefined || raw === null) return null;
  const text = ("" + raw).trim();
  if (!text || text.indexOf("\\") !== -1 || text.split("").some((ch) => AMAZON_ASCII.indexOf(ch) === -1)) return null;
  const scheme = text.indexOf("https://") === 0 ? 8 : text.indexOf("http://") === 0 ? 7 : 0;
  if (!scheme) return null;
  const rest = text.substring(scheme);
  if (!rest || "/?#".indexOf(rest.charAt(0)) !== -1) return null;
  const cut = amazonCutAt(rest, "/?#");
  const authority = cut === -1 ? rest : rest.substring(0, cut);
  if (!authority || authority.indexOf("@") !== -1) return null;
  const colon = authority.indexOf(":");
  const host = (colon === -1 ? authority : authority.substring(0, colon)).toLowerCase();
  const port = colon === -1 ? "" : authority.substring(colon + 1);
  if (!host || host.charAt(0) === "." || host.charAt(host.length - 1) === "." || host.indexOf("..") !== -1) return null;
  if (!host.split("").every((ch) => AMAZON_HOST_CHARS.indexOf(ch) !== -1)) return null;
  if (port && port !== "80" && port !== "443") return null;
  const tail = cut === -1 ? "" : rest.substring(cut);
  const hash = tail.indexOf("#");
  const noHash = hash === -1 ? tail : tail.substring(0, hash);
  const queryAt = noHash.indexOf("?");
  const path = amazonDecode(queryAt === -1 ? noHash || "/" : noHash.substring(0, queryAt) || "/");
  const query = queryAt === -1 ? "" : amazonDecode(noHash.substring(queryAt + 1));
  return { href: text, host: host, path: path, query: query };
}

function amazonQueryHasUrl(query) {
  return ("" + query).split("&").some((part) => {
    const eq = part.indexOf("=");
    const key = (eq === -1 ? part : part.substring(0, eq)).toLowerCase();
    return key === "url";
  });
}

function amazonWrapperPath(path) {
  const lower = ("" + path).toLowerCase();
  return "/sspa/click /gp/r.html /gp/redirect".split(" ").some((part) => lower.indexOf(part) !== -1);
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

export {
  amazonHostOf,
  isAmazonUrl,
  isAmazonImageUrl,
  isAmazonShortUrl,
  parseGiftUrl,
  canonicalAmazonUrl,
  amazonProductUrl,
  clientGiftUrl,
  amazonHopAllowed,
};
