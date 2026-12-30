import { util, runtime } from "@aws-appsync/utils";

export function request(ctx) {
  if (ctx.stash.notFound || !ctx.stash.list) runtime.earlyReturn(null); // early-return-null: missing list, getListOpen already failed closed
  const list = ctx.stash.list;
  const userId = ctx.stash.userId;
  const locked = creditLockError(list, userId, ctx.stash.friendIds || []);
  if (locked) util.error(locked);
  const gift = findGift(ctx.stash.gifts, ctx.args.giftId);
  if (!gift) util.error("This gift wasn't found.");
  ctx.stash.currentGift = gift;
  const claim = (ctx.stash.claims || []).find(
    (row) => row.giftId === ctx.args.giftId && row.slot === ctx.args.slot,
  );
  if (!claim || claim.shopperId !== userId || claim.status === "OPEN") {
    util.error("That gift isn't yours to change.");
  }
  let label = "";
  if (ctx.args.credit) {
    const check = validateFromLabel(ctx.args.fromLabel);
    if (check.error) util.error(check.error);
    label = check.value;
  }
  ctx.stash.nextCredit = !!ctx.args.credit;
  ctx.stash.nextLabel = label;
  const values = { ":credit": ctx.stash.nextCredit };
  let expression = "SET credit = :credit REMOVE fromLabel";
  if (label) {
    expression = "SET credit = :credit, fromLabel = :label";
    values[":label"] = label;
  }
  return {
    operation: "TransactWriteItems",
    transactItems: [
      {
        table: tbl("lists"),
        operation: "ConditionCheck",
        key: util.dynamodb.toMapValues({ id: list.id }),
        condition: { expression: "attribute_not_exists(thanksOpenedAt)" },
      },
      {
        table: tbl("claims"),
        operation: "UpdateItem",
        key: util.dynamodb.toMapValues({ listId: list.id, sk: slotKey(ctx.args.giftId, ctx.args.slot) }),
        update: {
          expression: expression,
          expressionValues: util.dynamodb.toMapValues(values),
        },
        condition: {
          expression: "shopperId = :me AND #status <> :open",
          expressionNames: { "#status": "status" },
          expressionValues: util.dynamodb.toMapValues({ ":me": userId, ":open": "OPEN" }),
        },
      },
    ],
  };
}

export function response(ctx) {
  if (ctx.error) {
    const reasons = ctx.result && ctx.result.cancellationReasons ? ctx.result.cancellationReasons : [];
    util.error(creditCancelError(reasons, ctx.error.message), ctx.error.type);
  }
  const claims = ctx.stash.claims || [];
  claims.forEach((claim) => {
    if (claim.slot === ctx.args.slot && claim.giftId === ctx.args.giftId) {
      claim.credit = ctx.stash.nextCredit;
      claim.fromLabel = ctx.stash.nextLabel || null;
    }
  });
  ctx.stash.result = shopperGiftView(
    ctx.stash.currentGift,
    claims,
    ctx.stash.userId,
    ctx.stash.associateTag,
    false,
    {},
    [],
  );
  return ctx.stash.result;
}
