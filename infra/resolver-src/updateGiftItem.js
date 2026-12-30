import { util, runtime } from "@aws-appsync/utils";

export function request(ctx) {
  if (ctx.stash.notFound || !ctx.stash.list) runtime.earlyReturn(null);
  if (ctx.stash.list.revealedAt) util.error("This list is revealed.");
  const locked = seasonLockError(ctx.stash.list);
  if (locked) util.error(locked);
  const current = findGift(ctx.stash.gifts, ctx.args.id);
  if (!current) util.error("This gift wasn't found.");
  const nextPrice = ctx.args.price === undefined ? current.price : ctx.args.price;
  let nextPriceSource = null;
  if (ctx.args.priceSource) nextPriceSource = ctx.args.priceSource;
  else if (ctx.args.price === undefined || ctx.args.price === null) nextPriceSource = current.priceSource;
  const incomingUrl = ctx.args.url === undefined || ctx.args.url === null ? current.url : ctx.args.url;
  const keepUrl = incomingUrl === current.url;
  const parsed = validateGiftInput(
    giftSaveInput(
      {
        kind: current.kind,
        title: ctx.args.title === undefined || ctx.args.title === null ? current.title : ctx.args.title,
        url: incomingUrl,
        notes: ctx.args.notes === undefined || ctx.args.notes === null ? current.notes : ctx.args.notes,
        price: nextPrice,
        priceSource: nextPriceSource,
        priceBand: ctx.args.priceBand === undefined ? current.priceBand : ctx.args.priceBand,
        imageUrl: ctx.args.imageUrl === undefined || ctx.args.imageUrl === null ? current.imageUrl : ctx.args.imageUrl,
        goalCents: ctx.args.goalCents === undefined ? current.goalCents : ctx.args.goalCents,
        quantity: ctx.args.quantity === undefined || ctx.args.quantity === null ? current.quantity : ctx.args.quantity,
        timingPhrase: ctx.args.timingPhrase || current.timingPhrase,
        membershipPhrase: ctx.args.membershipPhrase || current.membershipPhrase,
        image: ctx.args.image === undefined ? current.image : ctx.args.image,
      },
      keepUrl ? null : ctx.stash.resolvedUrl,
    ),
    { keepUrl: keepUrl, amazon: !!ctx.stash.amazon },
  );
  if (parsed.error) util.error(parsed.error);
  const change = claimQuantityChange(ctx.stash.claims || [], parsed.value.quantity, current.id, []);
  if (change.error) util.error(change.error);
  ctx.stash.currentGift = current;
  ctx.stash.giftValue = parsed.value;
  ctx.stash.claimChange = change;
  const values = {
    ":title": parsed.value.title,
    ":url": parsed.value.url,
    ":notes": parsed.value.notes,
    ":quantity": parsed.value.quantity,
  };
  let expression = "SET title = :title, #url = :url, notes = :notes, quantity = :quantity";
  const removes = [];
  const amazon = !!ctx.stash.amazon;
  const ownerKept = AMAZON_OWNER_PRICE_ALLOWED && current.priceSource === "OWNER";
  ctx.stash.giftPrice = parsed.value.price;
  ctx.stash.giftPriceSource = parsed.value.priceSource;
  if (parsed.value.price !== null && parsed.value.price !== undefined) {
    expression += ", price = :price";
    values[":price"] = parsed.value.price;
    if (parsed.value.priceSource) {
      expression += ", priceSource = :priceSource";
      values[":priceSource"] = parsed.value.priceSource;
    } else {
      removes.push("priceSource");
    }
  } else if (amazon) {
    if (ownerKept) {
      ctx.stash.giftPrice = current.price;
      ctx.stash.giftPriceSource = current.priceSource;
    } else {
      removes.push("price");
      removes.push("priceSource");
    }
  }
  if (parsed.value.priceBand) {
    expression += ", priceBand = :priceBand";
    values[":priceBand"] = parsed.value.priceBand;
  } else if (current.priceBand) {
    removes.push("priceBand");
  }
  if (amazon) {
    removes.push("imageUrl");
    removes.push("image");
  } else {
    if (parsed.value.imageUrl) {
      expression += ", imageUrl = :imageUrl";
      values[":imageUrl"] = parsed.value.imageUrl;
    } else if (current.imageUrl && amazonCdnImage(current.imageUrl)) {
      removes.push("imageUrl");
    }
    if (!parsed.value.image && current.image && amazonCdnImage(current.image)) removes.push("image");
  }
  if (parsed.value.goalCents) {
    expression += ", goalCents = :goalCents";
    values[":goalCents"] = parsed.value.goalCents;
  }
  if (parsed.value.timingPhrase) {
    expression += ", timingPhrase = :timingPhrase";
    values[":timingPhrase"] = parsed.value.timingPhrase;
  }
  if (parsed.value.membershipPhrase) {
    expression += ", membershipPhrase = :membershipPhrase";
    values[":membershipPhrase"] = parsed.value.membershipPhrase;
  }
  if (parsed.value.image) {
    expression += ", image = :image";
    values[":image"] = parsed.value.image;
  }
  if (removes.length) expression += " REMOVE " + removes.join(", ");
  return {
    operation: "UpdateItem",
    key: util.dynamodb.toMapValues({ listId: ctx.stash.list.id, sk: current.sk }),
    update: {
      expression: expression,
      expressionNames: { "#url": "url" },
      expressionValues: util.dynamodb.toMapValues(values),
    },
  };
}

export function response(ctx) {
  if (ctx.error) util.error(ctx.error.message, ctx.error.type);
  const gift = ctx.stash.currentGift;
  const value = ctx.stash.giftValue;
  gift.title = value.title;
  gift.url = value.url;
  gift.notes = value.notes;
  gift.price = ctx.stash.giftPrice;
  gift.priceSource = ctx.stash.giftPriceSource;
  gift.imageUrl = value.imageUrl;
  gift.image = value.image;
  gift.goalCents = value.goalCents;
  gift.listId = ctx.stash.list.id;
  gift.quantity = value.quantity;
  gift.timingPhrase = value.timingPhrase;
  gift.membershipPhrase = value.membershipPhrase;
  gift.priceBand = value.priceBand;
  gift.priceBand = giftBand(gift);
  gift.amazon = !!ctx.stash.amazon;
  return gift;
}
