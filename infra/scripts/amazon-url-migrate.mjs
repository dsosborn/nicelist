// Rewrite stored Amazon gift URLs to the canonical /dp/ASIN form.
//
//   node infra/scripts/amazon-url-migrate.mjs --prefix nicelist-dev
//   node infra/scripts/amazon-url-migrate.mjs --prefix nicelist-dev --apply
//   node infra/scripts/amazon-url-migrate.mjs --prefix nicelist --apply --cursor '<printed cursor>'
//
// Dry run is the default. --apply is required to write. The scan is paged and
// prints a cursor so a stopped run can resume. Logs contain counts and masked
// samples only. Unresolved short links, unsafe schemes, and unparseable URLs are
// listed by gift id, list id, and host. Apply mode exits non-zero if any remain
// unless --allow-unresolved is passed.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { amazonProductUrl, isAmazonShortUrl, parseGiftUrl } from "../lambda/product/amazon.mjs";
import { fetchProduct } from "../lambda/product/index.mjs";

const SAFE_PROTOCOLS = { "http:": 1, "https:": 1 };

export function encodeCursor(state) {
  return JSON.stringify({
    table: (state && state.table) || "gifts",
    token: state && state.token ? state.token : null,
    unresolved: (state && state.unresolved) || 0,
    unsafe: (state && state.unsafe) || 0,
    unparseable: (state && state.unparseable) || 0,
  });
}

export function decodeCursor(token) {
  let parsed;
  try {
    parsed = typeof token === "string" ? JSON.parse(token) : token;
  } catch {
    throw new Error("Pass --cursor with the JSON cursor printed by the previous run.");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Pass --cursor with the JSON cursor printed by the previous run.");
  }
  const table = parsed.table === "shopping" || parsed.table === "done" ? parsed.table : "gifts";
  return {
    table,
    token: parsed.token || parsed.gifts || parsed.shopping || null,
    unresolved: Number(parsed.unresolved) || 0,
    unsafe: Number(parsed.unsafe) || 0,
    unparseable: Number(parsed.unparseable) || 0,
  };
}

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
  if (options.cursor) options.cursor = decodeCursor(options.cursor);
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
    return new URL(url).hostname || "invalid-host";
  } catch {
    return "invalid-host";
  }
}

function reportRow(row, host) {
  return {
    giftId: attr(row, "id") || attr(row, "giftId"),
    listId: attr(row, "listId"),
    host: host || "invalid-host",
  };
}

export function inspectStoredUrl(raw) {
  const current = raw == null ? "" : String(raw);
  if (!current) return { status: "empty", host: "", href: "" };
  let parsed;
  try {
    parsed = new URL(current);
  } catch {
    return { status: "unparseable", host: "invalid-host", href: "" };
  }
  const host = parsed.hostname || parsed.protocol.replace(":", "") || "invalid-host";
  if (!SAFE_PROTOCOLS[parsed.protocol]) {
    return { status: "unsafe", host, href: "" };
  }
  const href = parsed.href;
  if (!parseGiftUrl(href)) return { status: "unparseable", host, href: "" };
  return { status: "ok", host, href };
}

export async function canonicalStoredUrl(url, resolve = fetchProduct) {
  const inspected = inspectStoredUrl(url);
  if (inspected.status === "empty") {
    return { url: url || "", unresolved: false, unsafe: false, unparseable: false };
  }
  if (inspected.status === "unsafe") {
    return { url: "", unresolved: false, unsafe: true, unparseable: false, host: inspected.host };
  }
  if (inspected.status === "unparseable") {
    return { url: "", unresolved: false, unsafe: false, unparseable: true, host: inspected.host };
  }
  const href = inspected.href;
  const direct = amazonProductUrl(href);
  if (direct) return { url: direct, unresolved: false, unsafe: false, unparseable: false };
  if (!isAmazonShortUrl(href)) return { url: url, unresolved: false, unsafe: false, unparseable: false };
  const page = await resolve(href);
  const next = page && page.url ? amazonProductUrl(page.url) || "" : "";
  return { url: next, unresolved: !next, unsafe: false, unparseable: false, host: inspected.host };
}

export async function planUrlMigration(rows, resolve = fetchProduct) {
  const updates = [];
  const unresolved = [];
  const unsafe = [];
  const unparseable = [];
  for (const row of rows || []) {
    const current = attr(row, "url");
    if (!current) continue;
    const next = await canonicalStoredUrl(current, resolve);
    if (next.unsafe) {
      unsafe.push(reportRow(row, next.host || maskHost(current)));
      continue;
    }
    if (next.unparseable) {
      unparseable.push(reportRow(row, next.host || maskHost(current)));
      continue;
    }
    if (next.unresolved) {
      unresolved.push(reportRow(row, next.host || maskHost(current)));
      continue;
    }
    if (!next.url || next.url === current) continue;
    updates.push({ row, from: current, to: next.url });
  }
  return { updates, unresolved, unsafe, unparseable };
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

export function formatReportLine(kind, item) {
  const host = item.host || (item.url ? maskHost(item.url) : "invalid-host");
  return `${kind} gift ${item.giftId} list ${item.listId} host ${host}`;
}

function printReports(plan) {
  plan.unresolved.forEach((item) => console.log(formatReportLine("unresolved", item)));
  plan.unsafe.forEach((item) => console.log(formatReportLine("unsafe", item)));
  plan.unparseable.forEach((item) => console.log(formatReportLine("unparseable", item)));
}

async function scanTable(kind, options, state, scanImpl) {
  const table = `${options.prefix}-${kind}`;
  const hash = kind === "gifts" ? "listId" : "shopperId";
  let token = state.table === kind ? state.token : null;
  const totals = { updates: 0, failed: 0 };
  do {
    const page = scanPage(table, options.region, token, scanImpl);
    const items = page.items
      .filter((item) => kind === "gifts" || attr(item, "sk").indexOf("PLAN#") === 0)
      .map((item) => ({ ...item, table: kind, hash }));
    const plan = await planUrlMigration(items);
    state.unresolved += plan.unresolved.length;
    state.unsafe += plan.unsafe.length;
    state.unparseable += plan.unparseable.length;
    totals.updates += plan.updates.length;
    plan.updates.slice(0, 5).forEach((item) => console.log(`sample ${maskHost(item.from)} -> ${maskHost(item.to)}`));
    printReports(plan);
    if (options.apply) {
      for (const item of plan.updates) {
        try {
          writeUrl(table, hash, item.row, item.to, options.region);
        } catch {
          totals.failed += 1;
          console.error(
            formatReportLine("write failed", {
              giftId: attr(item.row, "id") || attr(item.row, "giftId"),
              listId: attr(item.row, "listId"),
              host: maskHost(item.from),
            }),
          );
        }
      }
    }
    token = page.cursor;
    state.table = token ? kind : kind === "gifts" ? "shopping" : "done";
    state.token = token;
    console.log(encodeCursor(state));
  } while (token);
  return totals;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const state = options.cursor || decodeCursor(encodeCursor({}));
  console.log(`${options.apply ? "APPLY" : "DRY RUN"} for ${options.prefix} in ${options.region}`);
  let updates = 0;
  let failed = 0;
  if (state.table === "gifts") {
    const gifts = await scanTable("gifts", options, state);
    updates += gifts.updates;
    failed += gifts.failed;
  }
  if (state.table === "shopping" || state.table === "done") {
    if (state.table === "shopping") {
      const shopping = await scanTable("shopping", options, state);
      updates += shopping.updates;
      failed += shopping.failed;
    }
  }
  console.log(`Amazon URLs to rewrite: ${updates}`);
  console.log(`Unresolved short links: ${state.unresolved}`);
  console.log(`Unsafe schemes: ${state.unsafe}`);
  console.log(`Unparseable URLs: ${state.unparseable}`);
  console.log(encodeCursor(state));
  if (!options.apply) {
    console.log("Nothing was changed. Run again with --apply to write these changes.");
    return;
  }
  console.log(`rewrote ${updates - failed} rows`);
  const leftover = state.unresolved + state.unsafe + state.unparseable;
  if (failed || (leftover && !options.allowUnresolved)) process.exit(1);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
