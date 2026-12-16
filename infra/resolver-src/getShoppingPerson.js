import { util } from "@aws-appsync/utils";

export function request(ctx) {
  const listId = ctx.args.shoppingListId || "primary";
  const sk =
    !listId || listId === "primary"
      ? "PERSON#" + ctx.args.personId
      : "PERSON#" + listId + "#" + ctx.args.personId;
  return {
    operation: "GetItem",
    key: util.dynamodb.toMapValues({
      shopperId: ctx.stash.userId,
      sk: sk,
    }),
  };
}

export function response(ctx) {
  if (!ctx.result) util.error("That person isn't on your shopping list.");
  ctx.stash.person = ctx.result;
  ctx.stash.personId = ctx.args.personId;
  ctx.stash.needsFriends = ctx.result.personKind === "FRIEND";
  return ctx.result;
}
