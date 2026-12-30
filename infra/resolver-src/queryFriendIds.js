import { util, runtime } from "@aws-appsync/utils";

export function request(ctx) {
  if (!ctx.stash.needsFriends && ctx.stash.shape !== "shop" && !ctx.stash.thanks) {
    ctx.stash.friendIds = [];
    runtime.earlyReturn({ items: [] }); // early-return-passthrough: stash already holds the pipeline state
  }
  if (!ctx.stash.userId || (ctx.stash.thanks && !ctx.stash.list)) {
    ctx.stash.friendIds = [];
    runtime.earlyReturn({ items: [] }); // early-return-passthrough: stash already holds the pipeline state
  }
  return {
    operation: "Query",
    query: {
      expression: "userId = :userId AND begins_with(#sk, :sk)",
      expressionNames: { "#sk": "sk" },
      expressionValues: util.dynamodb.toMapValues({
        ":userId": ctx.stash.userId,
        ":sk": "FRIEND#",
      }),
    },
  };
}

export function response(ctx) {
  ctx.stash.friendIds = friendIdsOf(itemsOf(ctx.result));
  const field = ctx.info.fieldName;
  if (field === "reserveGift" || field === "setPurchased" || field === "releaseGift") {
    const err = openListError(ctx.stash.list, ctx.stash.userId, ctx.stash.friendIds);
    if (err) util.error(err);
    return ctx.stash.friendIds;
  }
  if (field === "setGiftCredit") {
    const err = creditLockError(ctx.stash.list, ctx.stash.userId, ctx.stash.friendIds);
    if (err) util.error(err);
    return ctx.stash.friendIds;
  }
  if (field === "pokeList") {
    if (!ctx.stash.list || !canView(ctx.stash.list, ctx.stash.userId, ctx.stash.friendIds)) {
      util.error("This list wasn't found.");
    }
    return ctx.stash.friendIds;
  }
  if (ctx.stash.list && (ctx.stash.shape === "shop" || ctx.stash.needsFriends)) {
    if (!canShop(ctx.stash.list, ctx.stash.userId, ctx.stash.friendIds)) {
      ctx.stash.notFound = true;
      ctx.stash.list = null;
    }
  }
  return ctx.stash.friendIds;
}
