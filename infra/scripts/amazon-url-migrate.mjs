// Rewrite stored Amazon gift URLs to the canonical /dp/ASIN form.
//
//   node infra/scripts/amazon-url-migrate.mjs --prefix nicelist-dev
//   node infra/scripts/amazon-url-migrate.mjs --prefix nicelist-dev --apply
//
// Dry run is the default. It prints counts and a sample and writes nothing.
// Do not run --apply against production from this change. After deploy, run the
// dry run first, then --apply on nicelist-dev, and only later on nicelist.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { amazonProductUrl, isAmazonShortUrl, isAmazonUrl } from "../lambda/product/amazon.mjs";
import { fetchProduct } from "../lambda/product/index.mjs";

export function parseArgs(argv) {
  const options = { apply: false, prefix: "", region: "us-east-1" };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--apply") options.apply = true;
    else if (arg === "--dry-run") options.apply = false;
    else if (arg === "--prefix") options.prefix = argv[++i] || "";
    else if (arg === "--region") options.region = argv[++i] || "";
    else throw new Error(`Unknown option ${arg}.`);
  }
  if (!/^nicelist(-[a-z0-9-]+)?$/.test(options.prefix)) {
    throw new Error("Pass --prefix nicelist (production) or --prefix nicelist-dev.");
  }
  return options;
}

function attr(item, name) {
  const value = item && item[name];
  if (!value) return "";
  if (value.S !== undefined) return value.S;
  return "";
}

export async function canonicalStoredUrl(url, resolve = fetchProduct) {
  if (!url || !isAmazonUrl(url)) return url || "";
  const direct = amazonProductUrl(url);
  if (direct) return direct;
  if (!isAmazonShortUrl(url)) return "";
  const page = await resolve(url);
  return (page && page.url) || "";
}

export async function planUrlMigration(rows, resolve = fetchProduct) {
  const updates = [];
  for (const row of rows || []) {
    const current = attr(row, "url");
    if (!current || !isAmazonUrl(current)) continue;
    const next = await canonicalStoredUrl(current, resolve);
    if (!next || next === current) continue;
    updates.push({ row, from: current, to: next });
  }
  return updates;
}

function aws(args, region) {
  const result = spawnSync("aws", [...args, "--region", region], { encoding: "utf8", maxBuffer: 512 * 1024 * 1024 });
  if (result.error) throw new Error(`Could not run aws ${args[0]} ${args[1]}.`);
  if (result.status !== 0) throw new Error((result.stderr || `aws ${args[0]} ${args[1]} failed`).trim());
  return result.stdout;
}

function scan(table, region) {
  const raw = aws(
    ["dynamodb", "scan", "--table-name", table, "--projection-expression", "#h, #sk, #url", "--expression-attribute-names", JSON.stringify({ "#h": table.endsWith("-gifts") ? "listId" : "shopperId", "#sk": "sk", "#url": "url" })],
    region,
  );
  return JSON.parse(raw).Items || [];
}

function writeUrl(table, hashKey, item, url, region) {
  aws(
    [
      "dynamodb",
      "update-item",
      "--table-name",
      table,
      "--key",
      JSON.stringify({ [hashKey]: { S: attr(item, hashKey) }, sk: { S: attr(item, "sk") } }),
      "--update-expression",
      "SET #url = :url",
      "--condition-expression",
      "#url = :from",
      "--expression-attribute-names",
      JSON.stringify({ "#url": "url" }),
      "--expression-attribute-values",
      JSON.stringify({ ":url": { S: url }, ":from": { S: attr(item, "url") } }),
    ],
    region,
  );
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const gifts = scan(`${options.prefix}-gifts`, options.region).map((item) => ({ ...item, table: "gifts", hash: "listId" }));
  const shopping = scan(`${options.prefix}-shopping`, options.region)
    .filter((item) => attr(item, "sk").indexOf("PLAN#") === 0)
    .map((item) => ({ ...item, table: "shopping", hash: "shopperId" }));
  const updates = await planUrlMigration(gifts.concat(shopping));
  console.log(`${options.apply ? "APPLY" : "DRY RUN"} for ${options.prefix} in ${options.region}`);
  console.log(`Amazon URLs to rewrite: ${updates.length}`);
  updates.slice(0, 5).forEach((item) => console.log(`${item.from} -> ${item.to}`));
  if (!options.apply) {
    console.log("Nothing was changed. Run again with --apply to write these changes.");
    return;
  }
  for (const item of updates) {
    writeUrl(`${options.prefix}-${item.row.table}`, item.row.hash, item.row, item.to, options.region);
  }
  console.log(`rewrote ${updates.length} rows`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
