import { util, runtime } from "@aws-appsync/utils";

export function request(ctx) {
  if (ctx.stash.notFound || !ctx.stash.list) runtime.earlyReturn(null); // early-return-null: missing list
  const list = ctx.stash.list;
  const reading = ctx.info.fieldName === "thankYouList";
  if (!list.revealedAt) {
    if (!reading) util.error("Reveal the list first.");
    ctx.stash.notFound = true;
    ctx.stash.list = null;
    runtime.earlyReturn(null); // early-return-null: thank-you list is closed
  }
  ctx.stash.skipClaims = false;
  if (reading) {
    if (!list.thanksOpenedAt) {
      ctx.stash.notFound = true;
      ctx.stash.list = null;
    }
    runtime.earlyReturn(null); // early-return-null: thank-you list query already loaded the list
  }
  return {
    operation: "UpdateItem",
    key: util.dynamodb.toMapValues({ id: list.id }),
    update: {
      expression: "SET thanksOpenedAt = if_not_exists(thanksOpenedAt, :now)",
      expressionValues: util.dynamodb.toMapValues({ ":now": util.time.nowISO8601() }),
    },
    condition: { expression: "attribute_exists(revealedAt)" },
  };
}

export function response(ctx) {
  if (ctx.error) util.error("Reveal the list first.", ctx.error.type);
  ctx.stash.list.thanksOpenedAt = ctx.result.thanksOpenedAt;
  return ctx.result;
}
