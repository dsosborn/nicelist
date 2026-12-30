import { util, runtime } from "@aws-appsync/utils";

function rowListId(row) {
  if (row.listId) return row.listId;
  if (row.sk === "LIST") return "primary";
  if (row.sk && row.sk.indexOf("LIST#") === 0) return row.sk.substring(5);
  return "primary";
}

function personSk(listId, personId) {
  if (!listId || listId === "primary") return "PERSON#" + personId;
  return "PERSON#" + listId + "#" + personId;
}

function planPrefix(listId, personId) {
  if (!listId || listId === "primary") return "PLAN#" + personId + "#";
  return "PLAN#" + listId + "#" + personId + "#";
}

export function request(ctx) {
  const rows = ctx.stash.rows || [];
  const field = ctx.info.fieldName;
  const listId = ctx.args.shoppingListId || ctx.args.id || "primary";
  const keys = rows
    .filter((row) => {
      if (field === "deleteShoppingList") return rowListId(row) === (ctx.args.id || "primary");
      if (field === "removeShoppingPerson") {
        return row.sk === personSk(listId, ctx.args.personId) || row.sk.indexOf(planPrefix(listId, ctx.args.personId)) === 0;
      }
      return false;
    })
    .map((row) => util.dynamodb.toMapValues({ shopperId: ctx.stash.userId, sk: row.sk }));
  ctx.stash.shoppingDeleteKeys = keys;
  const slice = keys.slice(0, 25);
  if (!slice.length) {
    finish(ctx, true);
    runtime.earlyReturn({ ok: true }); // early-return-passthrough: stash already holds the pipeline state
  }
  if (keys.length > 50) util.error("That's more than 50 items to remove at once.");
  const tables = {};
  tables[tbl("shopping")] = slice;
  return { operation: "BatchDeleteItem", tables: tables };
}

export function response(ctx) {
  if (ctx.error) util.error(ctx.error.message, ctx.error.type);
  ctx.stash.result = true;
  return true;
}
