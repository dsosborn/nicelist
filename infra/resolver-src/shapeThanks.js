import { util, runtime } from "@aws-appsync/utils";

export function request(ctx) {
  const list = ctx.stash.list;
  if (ctx.stash.notFound || !list) {
    if (ctx.info.parentTypeName === "Mutation") util.error("This list wasn't found.");
    ctx.stash.result = null;
    runtime.earlyReturn(null); // early-return-null: skip with no GraphQL payload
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
  runtime.earlyReturn(ctx.stash.result); // early-return-passthrough: stash already holds the pipeline state
}

export function response(ctx) {
  return ctx.stash.result;
}
