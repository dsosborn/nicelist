import { util } from "@aws-appsync/utils";

export function request(ctx) {
  const claims = ctx.identity && ctx.identity.claims ? ctx.identity.claims : {};
  ctx.stash.userId = ctx.identity ? ctx.identity.sub : null;
  ctx.stash.email = claims.email || "";
  ctx.stash.givenName = claims.name || "";
  ctx.stash.associateTag = "${associate_tag}";
  const field = ctx.info.fieldName;
  ctx.stash.shape = SHAPE_TAG;
  if (ctx.args && ctx.args.giftId) ctx.stash.giftId = ctx.args.giftId;
  if (ctx.args && ctx.args.id && (field === "updateGift" || field === "deleteGift" || field === "rateGift")) {
    ctx.stash.giftId = ctx.args.id;
  }
  return {};
}

export function response(ctx) {
  return SHAPE(ctx);
}
