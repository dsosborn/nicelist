import { util, runtime } from "@aws-appsync/utils";

export function request(ctx) {
  if (ctx.stash.notFound || !ctx.stash.list) runtime.earlyReturn(null); // early-return-null: missing list, getListOpen already failed closed
  const locked = seasonLockError(ctx.stash.list);
  if (locked) util.error(locked);
  const choice = pickReserve(ctx.stash.claims || [], ctx.stash.userId);
  ctx.stash.choice = choice;
  const gift = findGift(ctx.stash.gifts, ctx.stash.giftId);
  if (!gift) util.error("This gift wasn't found.");
  ctx.stash.currentGift = gift;
  if (choice.action === "taken") util.error("Already taken.");
  if (choice.action === "return") {
    runtime.earlyReturn(finish(ctx, shopperGiftView(gift, ctx.stash.claims, ctx.stash.userId, ctx.stash.associateTag, false)));
  }
  const note = validateShopperNote(ctx.args.note || "");
  if (note.error) util.error(note.error);
  ctx.stash.note = note.value;
  return {
    operation: "UpdateItem",
    key: util.dynamodb.toMapValues({
      listId: ctx.stash.listId,
      sk: slotKey(ctx.stash.giftId, choice.slot),
    }),
    update: {
      expression:
        "SET #status = :reserved, shopperId = :shopperId, shopperName = :shopperName, shopperNote = :shopperNote",
      expressionNames: { "#status": "status" },
      expressionValues: util.dynamodb.toMapValues({
        ":reserved": "RESERVED",
        ":shopperId": ctx.stash.userId,
        ":shopperName": profileName(ctx),
        ":shopperNote": note.value,
      }),
    },
    condition: {
      expression: "#status = :open",
      expressionNames: { "#status": "status" },
      expressionValues: util.dynamodb.toMapValues({ ":open": "OPEN" }),
    },
  };
}

export function response(ctx) {
  if (ctx.error) util.error("Already taken.");
  const claims = ctx.stash.claims || [];
  const choice = ctx.stash.choice;
  claims.forEach((claim) => {
    if (claim.slot === choice.slot) {
      claim.status = "RESERVED";
      claim.shopperId = ctx.stash.userId;
      claim.shopperName = profileName(ctx);
      claim.shopperNote = ctx.stash.note;
    }
  });
  ctx.stash.result = shopperGiftView(
    ctx.stash.currentGift,
    claims,
    ctx.stash.userId,
    ctx.stash.associateTag,
    false,
    {},
    ctx.stash.contributions || [],
  );
  const list = ctx.stash.list;
  ctx.stash.mail = {
    action: "claim",
    managerIds: managerIdsOf(list),
    recipientId: list.recipientId,
    actorId: ctx.stash.userId,
    visibility: list.visibility,
    giftTitle: ctx.stash.currentGift.title || "A gift",
    purchased: false,
    listName: list.name,
  };
  return ctx.stash.result;
}
