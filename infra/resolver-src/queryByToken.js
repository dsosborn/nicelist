import { util } from "@aws-appsync/utils";

export function request(ctx) {
  return {
    operation: "Query",
    index: "shareToken-index",
    query: {
      expression: "shareToken = :token",
      expressionValues: util.dynamodb.toMapValues({ ":token": ctx.args.token }),
    },
    limit: 1,
  };
}

export function response(ctx) {
  if (ctx.error) util.error(ctx.error.message, ctx.error.type);
  const items = itemsOf(ctx.result);
  const list = items.length ? items[0] : null;
  if (!list) {
    ctx.stash.notFound = true;
    ctx.stash.list = null;
    if (ctx.stash.shape === "guest") ctx.stash.guestMissing = true;
    return null;
  }
  ctx.stash.list = list;
  ctx.stash.listId = list.id;
  if (ctx.stash.shape === "guest" && guestShareState(list) !== "open") {
    ctx.stash.notFound = true;
    ctx.stash.list = null;
  }
  if (ctx.stash.shape === "shop") ctx.stash.needsFriends = true;
  return list;
}
