import { util, runtime } from "@aws-appsync/utils";

export function request(ctx) {
  if (ctx.info.fieldName !== "setPlannedPurchased") runtime.earlyReturn(null); // early-return-null: inbox copy only runs for setPlannedPurchased
  const rows = ctx.stash.rows || [];
  const plan = rows.find((row) => row.sk === "PLAN#" + ctx.args.personId + "#" + ctx.args.id) || null;
  const person = rows.find((row) => row.sk === "PERSON#" + ctx.args.personId) || null;
  if (!plan || !person || !person.refId) runtime.earlyReturn(null); // early-return-null: no linked recipient inbox to update
  const key = util.dynamodb.toMapValues({
    recipientId: person.refId,
    sk: "INBOX#" + ctx.args.id,
  });
  if (!ctx.args.purchased) {
    return {
      operation: "DeleteItem",
      key: key,
    };
  }
  return {
    operation: "PutItem",
    key: key,
    attributeValues: util.dynamodb.toMapValues(
      defined({
        title: plan.title || "A gift",
        price: displayPrice(plan),
        kind: plan.kind,
      }),
    ),
  };
}

export function response(ctx) {
  if (ctx.error) util.error(ctx.error.message, ctx.error.type);
  return ctx.result;
}
