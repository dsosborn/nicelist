import { util, runtime } from "@aws-appsync/utils";

export function request(ctx) {
  const rows = ctx.stash.gifts || [];
  const slice = rows.slice(25, 50);
  if (!slice.length || ctx.stash.notFound) runtime.earlyReturn({ unprocessedItems: {} }); // early-return-passthrough: stash already holds the pipeline state
  const keys = slice.map((row) => util.dynamodb.toMapValues({ listId: ctx.stash.listId, sk: row.sk }));
  const tables = {};
  tables[tbl("gifts")] = keys;
  return { operation: "BatchDeleteItem", tables: tables };
}

export function response(ctx) {
  if (ctx.error) util.error(ctx.error.message, ctx.error.type);
  return ctx.result;
}
