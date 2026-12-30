import { util, runtime } from "@aws-appsync/utils";

export function request(ctx) {
  const kind = ctx.args.kind;
  if (kind !== "FRIEND" && kind !== "CHILD") runtime.earlyReturn({ data: {} }); // early-return-passthrough: stash already holds the pipeline state
  if (!ctx.args.refId) util.error("Choose a person from your list.");
  const keys = shoppingPersonEdges(kind, ctx.args.refId).map((sk) =>
    util.dynamodb.toMapValues({ userId: ctx.stash.userId, sk: sk }),
  );
  const tables = {};
  tables[tbl("relationships")] = { keys: keys, consistentRead: false };
  return { operation: "BatchGetItem", tables: tables };
}

export function response(ctx) {
  if (ctx.error) util.error(ctx.error.message, ctx.error.type);
  const data = ctx.result && ctx.result.data ? ctx.result.data : {};
  const rows = (data[tbl("relationships")] || []).filter((item) => item);
  if (!shoppingPersonAllowed(ctx.args.kind, ctx.args.refId, rows)) {
    util.error("Choose a person from your list.");
  }
  return rows;
}
