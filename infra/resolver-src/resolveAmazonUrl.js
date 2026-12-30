import { util, runtime } from "@aws-appsync/utils";

export function request(ctx) {
  const field = ctx.info.fieldName;
  if (
    (field === "updateGift" || field === "updatePlannedGift") &&
    (ctx.args.url === undefined || ctx.args.url === null)
  ) {
    runtime.earlyReturn(null);
  }
  if (field === "updateGift") {
    const current = findGift(ctx.stash.gifts, ctx.args.id);
    if (current && ctx.args.url === current.url) runtime.earlyReturn(null);
  }
  if (field === "updatePlannedGift") {
    const plan = (ctx.stash.rows || []).find(
      (row) => row.personId === ctx.args.personId && row.giftId === ctx.args.id && row.sk.indexOf("PLAN#") === 0,
    );
    if (plan && ctx.args.url === plan.url) runtime.earlyReturn(null);
  }
  const url = clean(ctx.args.url);
  if (!url || !isAmazonShortUrl(url)) runtime.earlyReturn(null);
  return {
    operation: "Invoke",
    payload: { action: "resolve", url: url },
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
