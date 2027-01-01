import { util } from "@aws-appsync/utils";

export function request(ctx) {
  const recipientId = ctx.args.childId || ctx.args.refId || (ctx.stash.person && ctx.stash.person.refId);
  ctx.stash.recipientId = recipientId || "";
  if (!recipientId) {
    return {
      operation: "Query",
      index: "recipientId-index",
      query: {
        expression: "recipientId = :recipientId",
        expressionValues: util.dynamodb.toMapValues({ ":recipientId": "none" }),
      },
      limit: 1,
    };
  }
  return {
    operation: "Query",
    index: "recipientId-index",
    query: {
      expression: "recipientId = :recipientId",
      expressionValues: util.dynamodb.toMapValues({ ":recipientId": recipientId }),
    },
    limit: 50,
  };
}

export function response(ctx) {
  const items = itemsOf(ctx.result);
  ctx.stash.recipientLists = items;
  if (ctx.args.childId) {
    const managed = items.filter((list) => canManage(list, ctx.stash.userId));
    const last = managed.length ? managed[managed.length - 1] : null;
    if (!last) util.error("This child wasn't found.");
    ctx.stash.list = last;
    ctx.stash.listId = last.id;
    ctx.stash.skipClaims = false;
    return items;
  }
  const eligible = shoppingListsFor(items, ctx.stash.person, ctx.stash.userId, ctx.stash.friendIds || []);
  ctx.stash.personLists = eligible;
  const chosen = pickShoppingList(eligible, ctx.args.listId);
  if (chosen) {
    ctx.stash.list = chosen;
    ctx.stash.listId = chosen.id;
    ctx.stash.skipClaims = false;
  }
  return items;
}
