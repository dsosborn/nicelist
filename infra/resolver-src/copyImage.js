import { util, runtime } from "@aws-appsync/utils";

export function request(ctx) {
  const url = clean(ctx.args.imageUrl);
  if (!url) {
    return { operation: "Invoke", payload: { action: "copy", url: "" } };
  }
  if (isAmazonUrl(ctx.args.url) || isAmazonImageUrl(url)) {
    ctx.stash.copiedImage = null;
    runtime.earlyReturn(null); // early-return-null: Amazon images are not copied
  }
  return { operation: "Invoke", payload: { action: "copy", url: url, pageUrl: clean(ctx.args.url) } };
}

export function response(ctx) {
  if (ctx.error) {
    ctx.stash.copiedImage = null;
    return null;
  }
  const result = ctx.result || {};
  ctx.stash.copiedImage = result.imageUrl || null;
  return ctx.stash.copiedImage;
}
