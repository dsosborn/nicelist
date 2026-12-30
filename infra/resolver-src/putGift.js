import { util, runtime } from "@aws-appsync/utils";

export function request(ctx) {
  if (ctx.stash.notFound || !ctx.stash.list) runtime.earlyReturn(null);
  if (ctx.stash.list.revealedAt) util.error("This list is revealed.");
  const locked = seasonLockError(ctx.stash.list);
  if (locked) util.error(locked);
  const parsed = validateGiftInput({
    kind: ctx.args.kind,
    title: ctx.args.title,
    url: ctx.stash.resolvedUrl ? ctx.stash.resolvedUrl : ctx.args.url,
    notes: ctx.args.notes,
    quantity: ctx.args.quantity,
    price: ctx.args.price,
    priceSource: ctx.args.priceSource,
    priceBand: ctx.args.priceBand,
    imageUrl: ctx.args.imageUrl,
    goalCents: ctx.args.goalCents,
    timingPhrase: ctx.args.timingPhrase,
    membershipPhrase: ctx.args.membershipPhrase,
    color: ctx.args.color,
    size: ctx.args.size,
    variants: ctx.args.variants,
    image: ctx.args.image,
  });
  if (parsed.error) util.error(parsed.error);
  const id = util.autoId();
  const now = util.time.nowISO8601();
  const gift = parsed.value;
  gift.id = id;
  gift.listId = ctx.stash.list.id;
  gift.createdAt = now;
  gift.sk = now + "#" + id;
  if (ctx.stash.copiedImage && !isAmazonUrl(gift.url)) gift.imageUrl = ctx.stash.copiedImage;
  ctx.stash.gift = gift;
  const item = defined({
    id: id,
    listId: ctx.stash.list.id,
    sk: gift.sk,
    kind: gift.kind,
    title: gift.title,
    url: gift.url,
    imageUrl: gift.imageUrl,
    price: gift.price,
    priceSource: gift.priceSource,
    priceBand: gift.priceBand,
    goalCents: gift.goalCents,
    notes: gift.notes,
    quantity: gift.quantity,
    timingPhrase: gift.timingPhrase,
    membershipPhrase: gift.membershipPhrase,
    color: gift.color,
    size: gift.size,
    variants: gift.variants,
    image: gift.image,
    createdAt: now,
  });
  gift.priceBand = giftBand(gift);
  return {
    operation: "PutItem",
    key: util.dynamodb.toMapValues({ listId: ctx.stash.list.id, sk: gift.sk }),
    attributeValues: util.dynamodb.toMapValues(item),
  };
}

export function response(ctx) {
  if (ctx.error) util.error(ctx.error.message, ctx.error.type);
  return ctx.stash.gift;
}
