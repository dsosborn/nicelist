// One-off cleanup for Amazon images and prices that were copied from product pages before issue #12.
//
//   node infra/scripts/amazon-cleanup.mjs --prefix nicelist-dev            dry run
//   node infra/scripts/amazon-cleanup.mjs --prefix nicelist-dev --apply    write the changes
//   node infra/scripts/amazon-cleanup.mjs --prefix nicelist --apply --distribution-id E123...
//
// Run it after the Phase 1 change is deployed. It uses the aws CLI, so it needs credentials that
// can scan and update the gifts, shopping and ratings tables and delete from the gift-images bucket.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { isAmazonUrl } from "../lambda/product/amazon.mjs";

export const PRODUCTION_PREFIX = "nicelist";
export const PRODUCTION_IMAGE_BASE = "https://nicelist.co";
export const OWNER_PRICE_ALLOWED = true;

const COPIED_ATTRIBUTES = ["imageUrl", "image", "price", "priceSource"];
const INVALIDATION_CHUNK = 1000;

export function parseArgs(argv) {
  const options = { apply: false, prefix: "", region: "us-east-1", distributionId: "", imageBase: null };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--apply") options.apply = true;
    else if (arg === "--prefix") options.prefix = argv[++i] || "";
    else if (arg === "--region") options.region = argv[++i] || "";
    else if (arg === "--distribution-id") options.distributionId = argv[++i] || "";
    else if (arg === "--image-base") options.imageBase = argv[++i] || "";
    else throw new Error(`Unknown option ${arg}.`);
  }
  if (!/^nicelist(-[a-z0-9-]+)?$/.test(options.prefix)) {
    throw new Error("Pass --prefix nicelist (production) or --prefix nicelist-dev.");
  }
  if (options.imageBase === null) {
    options.imageBase = options.prefix === PRODUCTION_PREFIX ? PRODUCTION_IMAGE_BASE : "";
  }
  options.imageBase = options.imageBase.replace(/\/+$/, "");
  return options;
}

export function tableName(prefix, suffix) {
  return `${prefix}-${suffix}`;
}

export function bucketName(prefix) {
  return `${prefix}-gift-images`;
}

export function attr(item, name) {
  const value = item && item[name];
  if (!value) return "";
  if (value.S !== undefined) return value.S;
  if (value.N !== undefined) return value.N;
  return "";
}

function has(item, name) {
  return Boolean(item && item[name] && item[name].NULL !== true);
}

export function imageKeyOf(url, imageBase) {
  if (!url || !imageBase) return null;
  const head = `${imageBase}/gifts/`;
  if (url.indexOf(head) !== 0) return null;
  const id = url.slice(head.length);
  if (!/^[A-Za-z0-9-]+$/.test(id)) return null;
  return `gifts/${id}`;
}

// The attributes to REMOVE from an Amazon row, or [] when the row is fine.
export function copiedAttributesOf(item, ownerPriceAllowed = OWNER_PRICE_ALLOWED) {
  if (!isAmazonUrl(attr(item, "url"))) return [];
  const ownerPriced = ownerPriceAllowed && attr(item, "priceSource") === "OWNER";
  return COPIED_ATTRIBUTES.filter((name) => {
    if (!has(item, name)) return false;
    if (name === "price" || name === "priceSource") return !ownerPriced;
    return true;
  });
}

export function keyOf(item, hashKey) {
  return { [hashKey]: { S: attr(item, hashKey) }, sk: { S: attr(item, "sk") } };
}

export function removeUpdate(table, hashKey, item, names) {
  const expressionNames = {};
  names.forEach((name, index) => {
    expressionNames[`#a${index}`] = name;
  });
  return {
    table,
    key: keyOf(item, hashKey),
    expression: `REMOVE ${names.map((_, index) => `#a${index}`).join(", ")}`,
    names: expressionNames,
    condition: `attribute_exists(${hashKey})`,
  };
}

function belongsToGift(claimId, giftIds) {
  return giftIds.some((id) => claimId === id || claimId.indexOf(`${id}#`) === 0);
}

// Builds every write the cleanup needs from the three scanned tables.
export function planCleanup({ prefix, gifts, shopping, ratings, imageBase, ownerPriceAllowed = OWNER_PRICE_ALLOWED }) {
  const updates = { gifts: [], shopping: [], ratings: [] };
  const removedImages = [];
  const keptImages = [];
  const giftIds = [];
  const planIds = [];

  const keep = (item) => {
    const key = imageKeyOf(attr(item, "imageUrl"), imageBase);
    if (key) keptImages.push(key);
  };

  gifts.forEach((item) => {
    const names = copiedAttributesOf(item, ownerPriceAllowed);
    if (!names.length) {
      keep(item);
      return;
    }
    updates.gifts.push(removeUpdate(tableName(prefix, "gifts"), "listId", item, names));
    if (names.includes("price")) giftIds.push(attr(item, "id"));
    if (names.includes("imageUrl")) removedImages.push(imageKeyOf(attr(item, "imageUrl"), imageBase));
  });

  shopping.forEach((item) => {
    const sk = attr(item, "sk");
    let names = [];
    if (sk.indexOf("PLAN#") === 0) {
      names = copiedAttributesOf(item, ownerPriceAllowed);
      if (names.length) {
        if (names.includes("price")) planIds.push(attr(item, "giftId"));
        if (names.includes("imageUrl")) removedImages.push(imageKeyOf(attr(item, "imageUrl"), imageBase));
      } else {
        keep(item);
      }
    } else if (sk.indexOf("GIVEN#") === 0 || sk.indexOf("AGAIN#") === 0) {
      if (has(item, "price") && belongsToGift(attr(item, "claimId"), giftIds.filter(Boolean))) names = ["price"];
    }
    if (names.length) updates.shopping.push(removeUpdate(tableName(prefix, "shopping"), "shopperId", item, names));
  });

  ratings.forEach((item) => {
    const sk = attr(item, "sk");
    if (sk.indexOf("INBOX#") !== 0 || !has(item, "price")) return;
    if (!planIds.includes(sk.slice("INBOX#".length))) return;
    updates.ratings.push(removeUpdate(tableName(prefix, "ratings"), "recipientId", item, ["price"]));
  });

  const stillUsed = new Set(keptImages);
  const imageKeys = Array.from(new Set(removedImages.filter(Boolean))).filter((key) => !stillUsed.has(key));
  return { updates, imageKeys };
}

export function invalidationBatches(imageKeys) {
  const paths = imageKeys.map((key) => `/${key}`);
  const batches = [];
  for (let i = 0; i < paths.length; i += INVALIDATION_CHUNK) batches.push(paths.slice(i, i + INVALIDATION_CHUNK));
  return batches;
}

export function summarize(plan) {
  return {
    gifts: plan.updates.gifts.length,
    shopping: plan.updates.shopping.length,
    ratings: plan.updates.ratings.length,
    images: plan.imageKeys.length,
  };
}

function aws(args, region) {
  const result = spawnSync("aws", [...args, "--region", region], { encoding: "utf8", maxBuffer: 512 * 1024 * 1024 });
  if (result.error) throw new Error(`Could not run aws ${args[0]} ${args[1]}.`);
  if (result.status !== 0) throw new Error((result.stderr || `aws ${args[0]} ${args[1]} failed`).trim());
  return result.stdout;
}

const SCAN_NAMES = {
  "#h1": "listId",
  "#h2": "shopperId",
  "#h3": "recipientId",
  "#sk": "sk",
  "#id": "id",
  "#url": "url",
  "#img": "imageUrl",
  "#image": "image",
  "#price": "price",
  "#src": "priceSource",
  "#claim": "claimId",
  "#gift": "giftId",
};

function scan(table, region) {
  const out = aws(
    [
      "dynamodb",
      "scan",
      "--table-name",
      table,
      "--projection-expression",
      Object.keys(SCAN_NAMES).join(", "),
      "--expression-attribute-names",
      JSON.stringify(SCAN_NAMES),
      "--output",
      "json",
    ],
    region,
  );
  return (out.trim() ? JSON.parse(out) : {}).Items || [];
}

function applyUpdate(update, region) {
  aws(
    [
      "dynamodb",
      "update-item",
      "--table-name",
      update.table,
      "--key",
      JSON.stringify(update.key),
      "--update-expression",
      update.expression,
      "--expression-attribute-names",
      JSON.stringify(update.names),
      "--condition-expression",
      update.condition,
    ],
    region,
  );
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  const { prefix, region } = options;
  console.log(`${options.apply ? "APPLY" : "DRY RUN"} for ${prefix} in ${region}`);
  const plan = planCleanup({
    prefix,
    gifts: scan(tableName(prefix, "gifts"), region),
    shopping: scan(tableName(prefix, "shopping"), region),
    ratings: scan(tableName(prefix, "ratings"), region),
    imageBase: options.imageBase,
  });
  const counts = summarize(plan);
  console.log(`gifts rows to clean:    ${counts.gifts}`);
  console.log(`shopping rows to clean: ${counts.shopping}`);
  console.log(`ratings rows to clean:  ${counts.ratings}`);
  console.log(`gift images to delete:  ${counts.images}`);

  const batches = invalidationBatches(plan.imageKeys);
  if (!options.apply) {
    console.log("Nothing was changed. Run again with --apply to write these changes.");
    return;
  }
  for (const group of ["gifts", "shopping", "ratings"]) {
    plan.updates[group].forEach((update) => applyUpdate(update, region));
    console.log(`cleaned ${plan.updates[group].length} ${group} rows`);
  }
  plan.imageKeys.forEach((key) => aws(["s3", "rm", `s3://${bucketName(prefix)}/${key}`], region));
  console.log(`deleted ${plan.imageKeys.length} images from ${bucketName(prefix)}`);
  batches.forEach((paths) => {
    const args = ["cloudfront", "create-invalidation", "--paths", ...paths];
    if (options.distributionId) {
      aws([args[0], args[1], "--distribution-id", options.distributionId, ...args.slice(2)], region);
      console.log(`invalidated ${paths.length} paths`);
    } else {
      console.log(
        `Invalidate the cache: aws cloudfront create-invalidation --distribution-id <id> --paths ${paths.join(" ")}`,
      );
    }
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
