import { util, runtime } from "@aws-appsync/utils";

export function request(ctx) {
  if (ctx.stash.notFound || !ctx.stash.list) runtime.earlyReturn(null); // early-return-null: skip with no GraphQL payload
  const list = ctx.stash.list;
  const reading = ctx.info.fieldName === "thankYouList";
  if (!list.revealedAt) {
    if (!reading) util.error("Reveal the list first.");
    ctx.stash.notFound = true;
    ctx.stash.list = null;
    runtime.earlyReturn(null); // early-return-null: skip with no GraphQL payload
  }
  ctx.stash.skipClaims = false;
  if (reading) {
    if (!list.thanksOpenedAt) {
      ctx.stash.notFound = true;
      ctx.stash.list = null;
    }
    runtime.earlyReturn(list); // early-return-passthrough: stash already holds the pipeline state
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
