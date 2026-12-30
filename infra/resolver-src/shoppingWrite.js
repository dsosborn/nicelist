import { util, runtime } from "@aws-appsync/utils";

function listIdOf(ctx) {
  if (ctx.args && ctx.args.shoppingListId) return ctx.args.shoppingListId;
  const field = ctx.info.fieldName;
  if (field === "renameShoppingList" || field === "deleteShoppingList" || field === "shoppingList") {
    return (ctx.args && ctx.args.id) || "primary";
  }
  return "primary";
}

function listSk(listId) {
  if (!listId || listId === "primary") return "LIST";
  return "LIST#" + listId;
}

function personSk(listId, personId) {
  if (!listId || listId === "primary") return "PERSON#" + personId;
  return "PERSON#" + listId + "#" + personId;
}

function planSk(listId, personId, giftId) {
  if (!listId || listId === "primary") return "PLAN#" + personId + "#" + giftId;
  return "PLAN#" + listId + "#" + personId + "#" + giftId;
}

function againSk(listId, claimId) {
  if (!listId || listId === "primary") return "AGAIN#" + claimId;
  return "AGAIN#" + listId + "#" + claimId;
}

function person(rows, personId, listId) {
  return rows.find((row) => row.sk === personSk(listId, personId)) || null;
}

export function request(ctx) {
  const field = ctx.info.fieldName;
  const me = ctx.stash.userId;
  const rows = ctx.stash.rows || [];
  const year = shoppingActiveYear(rows, ctx.stash.profile);
  ctx.stash.activeYear = year;
  const listId = listIdOf(ctx);
  if (field === "createShoppingList") {
    const parsed = validateListName(ctx.args.name);
    if (parsed.error) util.error(parsed.error);
    const id = util.autoId();
    ctx.stash.result = { id: id, name: parsed.value };
    return {
      operation: "PutItem",
      key: util.dynamodb.toMapValues({ shopperId: me, sk: "LIST#" + id }),
      attributeValues: util.dynamodb.toMapValues({ listId: id, name: parsed.value }),
    };
  }
  if (field === "renameShoppingList") {
    const parsed = validateListName(ctx.args.name);
    if (parsed.error) util.error(parsed.error);
    const seasonSk = rows.find((row) => row.sk === shoppingListKey(year))
      ? shoppingListKey(year)
      : year === 2026 && rows.find((row) => row.sk === "LIST")
        ? "LIST"
        : shoppingListKey(year);
    const sortKey = listId && listId !== "primary" ? listSk(listId) : seasonSk;
    return {
      operation: "UpdateItem",
      key: util.dynamodb.toMapValues({ shopperId: me, sk: sortKey }),
      update: {
        expression: "SET #name = :name",
        expressionNames: { "#name": "name" },
        expressionValues: util.dynamodb.toMapValues({ ":name": parsed.value }),
      },
    };
  }
  if (field === "addShoppingPerson") {
    const parsed = validateDisplayName(ctx.args.name);
    if (parsed.error) util.error(parsed.error);
    if ((ctx.args.kind === "FRIEND" || ctx.args.kind === "CHILD") && !ctx.args.refId) {
      util.error("Choose a person from your list.");
    }
    const id = util.autoId();
    ctx.stash.savedPerson = {
      id: id,
      name: parsed.value,
      kind: ctx.args.kind,
      refId: ctx.args.refId || null,
      standingNote: null,
    };
    const item = defined({
      personId: id,
      listId: listId,
      name: parsed.value,
      personKind: ctx.args.kind,
      refId: ctx.args.refId,
    });
    return {
      operation: "PutItem",
      key: util.dynamodb.toMapValues({ shopperId: me, sk: personSk(listId, id) }),
      attributeValues: util.dynamodb.toMapValues(item),
    };
  }
  if (field === "setStandingNote") {
    if (!person(rows, ctx.args.personId, listId)) util.error("That person isn't on your shopping list.");
    const note = clean(ctx.args.note);
    if (note.length > LIMITS.standingNote) util.error("That note is too long.");
    return {
      operation: "UpdateItem",
      key: util.dynamodb.toMapValues({ shopperId: me, sk: personSk(listId, ctx.args.personId) }),
      update: {
        expression: "SET standingNote = :note",
        expressionValues: util.dynamodb.toMapValues({ ":note": note }),
      },
    };
  }
  if (field === "addPlannedGift" || field === "updatePlannedGift") {
    if (!person(rows, ctx.args.personId, listId)) util.error("That person isn't on your shopping list.");
    const existingPlan =
      field === "updatePlannedGift"
        ? rows.find((row) => row.personId === ctx.args.personId && row.giftId === ctx.args.id && row.sk.indexOf("PLAN#") === 0)
        : null;
    const incomingUrl =
      field === "updatePlannedGift" && (ctx.args.url === undefined || ctx.args.url === null)
        ? existingPlan && existingPlan.url
        : ctx.args.url;
    const keepUrl = !!(existingPlan && incomingUrl === existingPlan.url);
    const parsed = validateGiftInput(giftSaveInput(Object.assign({}, ctx.args, { url: incomingUrl }), keepUrl ? null : ctx.stash.resolvedUrl), {
      keepUrl: keepUrl,
      amazon: !!ctx.stash.amazon,
    });
    if (parsed.error) util.error(parsed.error);
    const id = field === "updatePlannedGift" ? ctx.args.id : util.autoId();
    const namedPlan = planSk(listId, ctx.args.personId, id);
    const existing = rows.find((row) => row.sk === namedPlan);
    const carriedImage =
      ctx.args.image === undefined && existing ? existing.image || null : parsed.value.image;
    const image = ctx.stash.amazon || amazonCdnImage(carriedImage) ? null : carriedImage;
    const planSortKey =
      listId && listId !== "primary" ? namedPlan : existingPlan ? existingPlan.sk : planKey(year, ctx.args.personId, id);
    ctx.stash.planSk = planSortKey;
    ctx.stash.savedPlan = {
      id: id,
      personId: ctx.args.personId,
      kind: parsed.value.kind,
      title: parsed.value.title,
      url: parsed.value.url,
      price: parsed.value.price,
      priceSource: parsed.value.priceSource,
      imageUrl: parsed.value.imageUrl,
      notes: parsed.value.notes,
      timingPhrase: parsed.value.timingPhrase,
      membershipPhrase: parsed.value.membershipPhrase,
      color: parsed.value.color,
      size: parsed.value.size,
      variants: parsed.value.variants,
      image: image,
      purchased: false,
      againNextYear: false,
      amazon: !!ctx.stash.amazon,
    };
    const media = retailerMedia(ctx.stash.savedPlan);
    ctx.stash.savedPlan.imageUrl = media.imageUrl;
    ctx.stash.savedPlan.image = media.image;
    ctx.stash.savedPlan.price = media.price;
    ctx.stash.savedPlan.priceSource = media.priceSource;
    const item = defined({
      giftId: id,
      personId: ctx.args.personId,
      listId: listId,
      kind: parsed.value.kind,
      title: parsed.value.title,
      url: parsed.value.url,
      price: parsed.value.price,
      priceSource: parsed.value.priceSource,
      imageUrl: parsed.value.imageUrl,
      notes: parsed.value.notes,
      timingPhrase: parsed.value.timingPhrase,
      membershipPhrase: parsed.value.membershipPhrase,
      color: parsed.value.color,
      size: parsed.value.size,
      variants: parsed.value.variants,
      image: image,
      purchased: false,
      againNextYear: false,
    });
    return {
      operation: "PutItem",
      key: util.dynamodb.toMapValues({ shopperId: me, sk: planSortKey }),
      attributeValues: util.dynamodb.toMapValues(item),
    };
  }
  if (field === "setPlannedPurchased") {
    const existingPlan = rows.find(
      (row) => row.personId === ctx.args.personId && row.giftId === ctx.args.id && row.sk.indexOf("PLAN#") === 0,
    );
    return {
      operation: "UpdateItem",
      key: util.dynamodb.toMapValues({
        shopperId: me,
        sk:
          listId && listId !== "primary"
            ? planSk(listId, ctx.args.personId, ctx.args.id)
            : existingPlan
              ? existingPlan.sk
              : planKey(year, ctx.args.personId, ctx.args.id),
      }),
      update: {
        expression: "SET purchased = :purchased",
        expressionValues: util.dynamodb.toMapValues({ ":purchased": ctx.args.purchased }),
      },
    };
  }
  if (field === "setAgainNextYear") {
    return {
      operation: "UpdateItem",
      key: util.dynamodb.toMapValues({
        shopperId: me,
        sk: listId && listId !== "primary" ? againSk(listId, ctx.args.claimId) : againKey(year, ctx.args.claimId),
      }),
      update: {
        expression: "SET personId = :personId, #on = :on, title = :title, price = :price, claimId = :claimId, listId = :listId",
        expressionNames: { "#on": "on" },
        expressionValues: util.dynamodb.toMapValues({
          ":personId": ctx.args.personId,
          ":on": ctx.args.again,
          ":title": ctx.args.title || "",
          ":price": ctx.args.price == null ? 0 : ctx.args.price,
          ":claimId": ctx.args.claimId,
          ":listId": listId,
        }),
      },
    };
  }
  if (field === "deletePlannedGift") {
    const existingPlan = rows.find(
      (row) => row.personId === ctx.args.personId && row.giftId === ctx.args.id && row.sk.indexOf("PLAN#") === 0,
    );
    return {
      operation: "DeleteItem",
      key: util.dynamodb.toMapValues({
        shopperId: me,
        sk:
          listId && listId !== "primary"
            ? planSk(listId, ctx.args.personId, ctx.args.id)
            : existingPlan
              ? existingPlan.sk
              : planKey(year, ctx.args.personId, ctx.args.id),
      }),
    };
  }
  runtime.earlyReturn(null);
}

export function response(ctx) {
  if (ctx.error) util.error(ctx.error.message, ctx.error.type);
  const field = ctx.info.fieldName;
  if (field === "createShoppingList") {
    const prior = ctx.stash.result || {};
    const written = ctx.result || {};
    ctx.stash.result = {
      id: prior.id || written.listId || written.id,
      name: prior.name || written.name,
    };
    return ctx.stash.result;
  }
  if (field === "addShoppingPerson" || field === "setStandingNote") {
    const saved = ctx.stash.savedPerson;
    if (field === "setStandingNote") {
      const existing = person(ctx.stash.rows || [], ctx.args.personId, listIdOf(ctx));
      ctx.stash.result = {
        id: ctx.args.personId,
        name: existing ? existing.name : "",
        kind: existing ? existing.personKind : "NAME",
        refId: existing ? existing.refId : null,
        standingNote: clean(ctx.args.note),
      };
      return ctx.stash.result;
    }
    ctx.stash.result = saved;
    return saved;
  }
  if (field === "addPlannedGift" || field === "updatePlannedGift" || field === "setPlannedPurchased") {
    const plan = ctx.stash.savedPlan;
    if (field === "setPlannedPurchased" && plan) plan.purchased = ctx.args.purchased;
    if (!plan && field === "setPlannedPurchased") {
      ctx.stash.result = {
        id: ctx.args.id,
        personId: ctx.args.personId,
        kind: "CUSTOM",
        title: null,
        url: null,
        price: null,
        notes: null,
        timingPhrase: null,
        membershipPhrase: null,
        purchased: ctx.args.purchased,
        againNextYear: false,
      };
      return ctx.stash.result;
    }
    if (plan) plan.url = cleanStoredUrl(plan.url);
    ctx.stash.result = plan;
    return plan;
  }
  if (field === "deletePlannedGift") {
    ctx.stash.result = {
      id: ctx.args.id,
      personId: ctx.args.personId,
      kind: "CUSTOM",
      title: null,
      url: null,
      price: null,
      notes: null,
      timingPhrase: null,
      membershipPhrase: null,
      purchased: false,
      againNextYear: false,
    };
    return ctx.stash.result;
  }
  if (field === "setAgainNextYear") {
    ctx.stash.result = ctx.args.again;
    return ctx.args.again;
  }
  return ctx.stash.rows;
}
