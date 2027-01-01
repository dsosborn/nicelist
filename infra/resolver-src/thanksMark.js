import { util } from "@aws-appsync/utils";

export function request(ctx) {
  if (ctx.stash.notFound || !ctx.stash.list) util.error("This list wasn't found.");
  if (!ctx.stash.list.thanksOpenedAt) util.error("Open the thank-you list first.");
  const groupId = clean(ctx.args.groupId);
  if (groupId.indexOf("giver-") !== 0 || groupId.length > 20) {
    util.error("That group can't be marked thanked.");
  }
  return {
    operation: "UpdateItem",
    key: util.dynamodb.toMapValues({ id: ctx.stash.list.id }),
    update: {
      expression: ctx.args.thanked ? "ADD thankedGroups :group" : "DELETE thankedGroups :group",
      expressionValues: { ":group": util.dynamodb.toStringSet([groupId]) },
    },
    condition: { expression: "attribute_exists(thanksOpenedAt)" },
  };
}

export function response(ctx) {
  if (ctx.error) util.error("Open the thank-you list first.", ctx.error.type);
  ctx.stash.result = true;
  return true;
}
