// Rewrite stored Amazon gift URLs to the canonical /dp/ASIN form.
//
//   node infra/scripts/amazon-url-migrate.mjs --prefix nicelist-dev
//   node infra/scripts/amazon-url-migrate.mjs --prefix nicelist-dev --apply
//   node infra/scripts/amazon-url-migrate.mjs --prefix nicelist --apply --cursor '<printed cursor>'
//
// Dry run is the default. --apply is required to write. The scan is paged and
// prints a cursor so a stopped run can resume. Logs contain counts and masked
// samples only. Unresolved short links are listed by gift id, list id, and host.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { amazonProductUrl, isAmazonShortUrl, isAmazonUrl } from "../lambda/product/amazon.mjs";
import { fetchProduct } from "../lambda/product/index.mjs";

export function parseArgs(argv) {
  const options = { apply: false, prefix: "", region: "us-east-1", cursor: null, allowUnresolved: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--apply") options.apply = true;
    else if (arg === "--dry-run") options.apply = false;
    else if (arg === "--allow-unresolved") options.allowUnresolved = true;
    else if (arg === "--prefix") options.prefix = argv[++i] || "";
    else if (arg === "--region") options.region = argv[++i] || "";
    else if (arg === "--cursor") options.cursor = argv[++i] || "";
    else throw new Error(`Unknown option ${arg}.`);
  }
  if (!/^nicelist(-[a-z0-9-]+)?$/.test(options.prefix)) {
    throw new Error("Pass --prefix nicelist (production) or --prefix nicelist-dev.");
  }
  if (options.cursor) {
    try {
      options.cursor = JSON.parse(options.cursor);
    } catch {
      throw new Error("Pass --cursor with the JSON cursor printed by the previous run.");
    }
  }
  return options;
}

function attr(item, name) {
  const value = item && item[name];
  if (!value) return "";
  if (value.S !== undefined) return value.S;
  return "";
}

export function maskHost(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return "invalid-host";
  }
}

export async function canonicalStoredUrl(url, resolve = fetchProduct) {
  if (!url || !isAmazonUrl(url)) return { url: url || "", unresolved: false };
  const direct = amazonProductUrl(url);
  if (direct) return { url: direct, unresolved: false };
  if (!isAmazonShortUrl(url)) return { url: "", unresolved: false };
  const page = await resolve(url);
  const next = page && page.url ? amazonProductUrl(page.url) || "" : "";
  return { url: next, unresolved: !next };
}

export async function planUrlMigration(rows, resolve = fetchProduct) {
  const updates = [];
  const unresolved = [];
  for (const row of rows || []) {
    const current = attr(row, "url");
    if (!current || !isAmazonUrl(current)) continue;
    const next = await canonicalStoredUrl(current, resolve);
    if (next.unresolved) {
      unresolved.push({
        giftId: attr(row, "id") || attr(row, "giftId"),
        listId: attr(row, "listId"),
        host: maskHost(current),
      });
      continue;
    }
    if (!next.url || next.url === current) continue;
    updates.push({ row, from: current, to: next.url });
  }
  return { updates, unresolved };
}

function aws(args, region) {
  const result = spawnSync("aws", [...args, "--region", region], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  if (result.error) throw new Error(`Could not run aws ${args[0]} ${args[1]}.`);
  if (result.status !== 0) throw new Error((result.stderr || `aws ${args[0]} ${args[1]} failed`).trim());
  return result.stdout;
}

export function scanPage(table, region, startKey, scanImpl = aws) {
  const hash = table.endsWith("-gifts") ? "listId" : "shopperId";
  const args = [
    "dynamodb",
    "scan",
    "--table-name",
    table,
    "--projection-expression",
    "#h, #sk, #id, #gift, #list, #url",
    "--expression-attribute-names",
    JSON.stringify({ "#h": hash, "#sk": "sk", "#id": "id", "#gift": "giftId", "#list": "listId", "#url": "url" }),
    "--max-items",
    "100",
  ];
  if (startKey) args.push("--starting-token", startKey);
  const page = JSON.parse(scanImpl(args, region) || "{}");
  return { items: page.Items || [], cursor: page.NextToken || null };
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

async function scanTable(table, region, startKey) {
  const items = [];
  let cursor = startKey || null;
  do {
    const page = scanPage(table, region, cursor);
    items.push(...page.items);
    cursor = page.cursor;
    if (cursor) console.log(`cursor ${table}: ${cursor}`);
  } while (cursor);
  return items;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const start = options.cursor || {};
  const gifts = (await scanTable(`${options.prefix}-gifts`, options.region, start.gifts || null)).map((item) => ({
    ...item,
    table: "gifts",
    hash: "listId",
  }));
  const shopping = (await scanTable(`${options.prefix}-shopping`, options.region, start.shopping || null))
    .filter((item) => attr(item, "sk").indexOf("PLAN#") === 0)
    .map((item) => ({ ...item, table: "shopping", hash: "shopperId" }));
  const plan = await planUrlMigration(gifts.concat(shopping));
  console.log(`${options.apply ? "APPLY" : "DRY RUN"} for ${options.prefix} in ${options.region}`);
  console.log(`Amazon URLs to rewrite: ${plan.updates.length}`);
  console.log(`Unresolved short links: ${plan.unresolved.length}`);
  plan.updates.slice(0, 5).forEach((item) => console.log(`sample ${maskHost(item.from)} -> ${maskHost(item.to)}`));
  plan.unresolved.forEach((item) => console.log(`unresolved gift ${item.giftId} list ${item.listId} host ${item.host}`));
  if (!options.apply) {
    console.log("Nothing was changed. Run again with --apply to write these changes.");
    if (plan.unresolved.length) process.exitCode = 0;
    return;
  }
  let failed = 0;
  for (const item of plan.updates) {
    try {
      writeUrl(`${options.prefix}-${item.row.table}`, item.row.hash, item.row, item.to, options.region);
    } catch (error) {
      failed += 1;
      console.error(`write failed for gift ${attr(item.row, "id") || attr(item.row, "giftId")} host ${maskHost(item.from)}`);
    }
  }
  console.log(`rewrote ${plan.updates.length - failed} rows`);
  if (failed || (plan.unresolved.length && !options.allowUnresolved)) process.exit(1);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
