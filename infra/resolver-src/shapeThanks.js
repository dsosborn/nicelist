import { util, runtime } from "@aws-appsync/utils";

export function request(ctx) {
  const list = ctx.stash.list;
  if (ctx.stash.notFound || !list) {
    if (ctx.info.parentTypeName === "Mutation") util.error("This list wasn't found.");
    ctx.stash.result = null;
    runtime.earlyReturn(null);
  }
  ctx.stash.result = shapeThankYouList(
    list,
    ctx.stash.gifts || [],
    ctx.stash.claims || [],
    ctx.stash.contributions || [],
    ctx.stash.profiles || {},
    ctx.stash.friendIds || [],
    ctx.stash.userId,
  );
  runtime.earlyReturn(ctx.stash.result);
}

export function response(ctx) {
  return ctx.stash.result;
}
