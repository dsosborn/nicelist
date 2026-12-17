// TypeScript copy of infra/lambda/product/amazon.mjs. The case table in infra/domain/amazon-cases.json
// is run against both so they cannot drift.

const AMAZON_RETAIL_DOMAINS: string[] = [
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

const AMAZON_SHORT_DOMAINS: string[] = ["amzn.to", "amzn.com", "amzn.eu", "amzn.asia", "a.co"];

const AMAZON_IMAGE_DOMAINS: string[] = [
  "media-amazon.com",
  "ssl-images-amazon.com",
  "images-amazon.com",
  "amazon-adsystem.com",
];

function amazonCutAt(text: string, chars: string): number {
  return chars.split("").reduce((cut: number, ch: string) => {
    const at = text.indexOf(ch);
    if (at === -1) return cut;
    return cut === -1 || at < cut ? at : cut;
  }, -1);
}

export function amazonHostOf(raw: unknown): string {
  if (raw === undefined || raw === null) return "";
  let text = ("" + raw).trim().toLowerCase();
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
  const end = host.split("").reduce((last: number, ch: string, index: number) => (ch === "." ? last : index + 1), 0);
  return host.substring(0, end);
}

function amazonHostMatches(host: string, domains: string[]): boolean {
  if (!host) return false;
  return domains.some(
    (domain: string) =>
      host === domain ||
      (host.length > domain.length &&
        host.substring(host.length - domain.length - 1) === "." + domain),
  );
}

export function isAmazonUrl(raw: unknown): boolean {
  const host = amazonHostOf(raw);
  return (
    amazonHostMatches(host, AMAZON_RETAIL_DOMAINS) || amazonHostMatches(host, AMAZON_SHORT_DOMAINS)
  );
}

export function isAmazonImageUrl(raw: unknown): boolean {
  return amazonHostMatches(amazonHostOf(raw), AMAZON_IMAGE_DOMAINS);
}
