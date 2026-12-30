import { util, runtime } from "@aws-appsync/utils";

export function request(ctx) {
  const list = ctx.stash.list;
  if (ctx.stash.notFound || !list) {
    if (ctx.info.parentTypeName === "Mutation") util.error("This list wasn't found.");
    runtime.earlyReturn(finish(ctx, null));
  }
  const shaped = shapeThankYouList(
    list,
    ctx.stash.gifts || [],
    ctx.stash.claims || [],
    ctx.stash.contributions || [],
    ctx.stash.profiles || {},
    ctx.stash.friendIds || [],
    ctx.stash.userId,
  );
  runtime.earlyReturn(finish(ctx, shaped));
}

export function response(ctx) {
  return ctx.stash.result;
}
