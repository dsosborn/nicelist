import { util, runtime } from "@aws-appsync/utils";

export function request(ctx) {
  const field = ctx.info.fieldName;
  if (
    (field === "updateGift" || field === "updatePlannedGift") &&
    (ctx.args.url === undefined || ctx.args.url === null)
  ) {
    runtime.earlyReturn(null);
  }
  const url = clean(ctx.args.url);
  if (!url || !isAmazonShortUrl(url)) runtime.earlyReturn(null);
  return {
    operation: "Invoke",
    payload: { url: url },
  };
}

export function response(ctx) {
  const resolved = ctx.result && ctx.result.url ? ctx.result.url : null;
  const canonical = resolved ? amazonProductUrl(resolved) : null;
  if (ctx.error || !canonical) {
    util.error("That Amazon short link could not be opened. Paste the product page link instead.");
  }
  ctx.stash.resolvedUrl = canonical;
  return canonical;
}
