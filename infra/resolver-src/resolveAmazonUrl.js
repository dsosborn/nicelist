import { util, runtime } from "@aws-appsync/utils";

export function request(ctx) {
  const field = ctx.info.fieldName;
  let incoming = ctx.args.url;
  let keepUrl = false;
  if (field === "updateGift" || field === "updatePlannedGift") {
    if (field === "updateGift") {
      const current = findGift(ctx.stash.gifts, ctx.args.id);
      if (!current) runtime.earlyReturn(null);
      incoming = ctx.args.url === undefined || ctx.args.url === null ? current.url : ctx.args.url;
      keepUrl = incoming === current.url;
    } else {
      const plan = (ctx.stash.rows || []).find(
        (row) => row.personId === ctx.args.personId && row.giftId === ctx.args.id && row.sk.indexOf("PLAN#") === 0,
      );
      incoming = ctx.args.url === undefined || ctx.args.url === null ? plan && plan.url : ctx.args.url;
      keepUrl = !!(plan && incoming === plan.url);
    }
  }
  const url = clean(incoming);
  if (!url) runtime.earlyReturn(null);
  if (!keepUrl && !giftUrlOk(url)) util.error("Link is invalid.");
  ctx.stash.keepUrl = keepUrl;
  return {
    operation: "Invoke",
    payload: { action: "resolveGift", url: url, resolveShort: !keepUrl, keepUrl: keepUrl },
  };
}

export function response(ctx) {
  const result = ctx.result || {};
  if (ctx.error || result.error) {
    util.error(result.error || "That Amazon short link could not be opened. Paste the product page link instead.");
  }
  ctx.stash.amazon = !!result.amazon;
  if (!ctx.stash.keepUrl) ctx.stash.resolvedUrl = result.url || null;
  return result.url || null;
}
