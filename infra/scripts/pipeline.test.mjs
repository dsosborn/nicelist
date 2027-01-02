import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import * as rules from "../domain/rules.mjs";
import { ownerGiftView } from "../domain/rules.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");
const built = path.join(root, "resolvers/built");
const manifest = JSON.parse(fs.readFileSync(path.join(root, "resolver-src/manifest.json"), "utf8"));

execFileSync(process.execPath, [path.join(here, "bundle-resolvers.mjs")], { stdio: "pipe" });

class EarlyReturn {
  constructor(value) {
    this.value = value;
  }
}

function loadResolver(name) {
  let source = fs.readFileSync(path.join(built, name + ".js"), "utf8");
  source = source.replaceAll("${name_prefix}", "nl");
  source = source.replaceAll("${associate_tag}", "tag-20");
  source = source.replace(/import\s+\{[^}]+\}\s+from\s+"@aws-appsync\/utils";\s*/g, "");
  source = source.replace(/export function /g, "function ");
  const util = {
    error(message) {
      const error = new Error(message);
      error.name = "AppSyncError";
      throw error;
    },
    autoId() {
      return "auto-" + Math.random().toString(16).slice(2);
    },
    time: { nowISO8601: () => "2026-12-30T00:00:00.000Z" },
    dynamodb: {
      toMapValues: (value) => value,
      toStringSet: (value) => value,
    },
  };
  const runtime = {
    earlyReturn(value) {
      throw new EarlyReturn(value);
    },
  };
  return new Function("util", "runtime", source + "\nreturn { request: request, response: response };")(util, runtime);
}

function keyOf(map) {
  return JSON.stringify(map);
}

function runPipeline(field, args, store, identity) {
  const pipeline = loadResolver("pipeline." + (field === "me" ? "Query." : "Mutation.") + field);
  const ctx = {
    args,
    stash: {},
    identity,
    info: { fieldName: field, parentTypeName: field === "me" ? "Query" : "Mutation" },
    result: null,
    prev: { result: null },
  };
  pipeline.request(ctx);
  const functions = manifest.pipelines[(field === "me" ? "Query." : "Mutation.") + field];
  let prev = ctx.prev.result;
  for (const name of functions) {
    const fn = loadResolver(name);
    ctx.prev = { result: prev };
    let request;
    try {
      request = fn.request(ctx);
    } catch (error) {
      if (!(error instanceof EarlyReturn)) throw error;
      prev = error.value;
      ctx.result = prev;
      continue;
    }
    const result = store(request, name);
    ctx.result = result;
    prev = fn.response(ctx);
    ctx.result = prev;
  }
  ctx.prev = { result: prev };
  ctx.result = prev;
  return pipeline.response(ctx);
}

function memoryStore(data) {
  data.writes = data.writes || [];
  return (request) => {
    if (!request || !request.operation) return null;
    if (request.operation === "GetItem") {
      const table = request.key.userId ? data.profiles : data.lists;
      return table[keyOf(request.key)] || null;
    }
    if (request.operation === "Query") {
      const listId = request.query.expressionValues[":listId"];
      const rows = (request.query.expression.indexOf("#sk") !== -1 || request.query.expression.indexOf("begins_with") !== -1
        ? data.claims
        : data.gifts
      ).filter((row) => row.listId === listId);
      return { items: rows };
    }
    if (request.operation === "UpdateItem") {
      data.writes.push(request);
      const gift = data.gifts.find((row) => row.listId === request.key.listId && row.sk === request.key.sk);
      if (gift && request.update && request.update.expressionValues) {
        const values = request.update.expressionValues;
        if (values[":title"] !== undefined) gift.title = values[":title"];
        if (values[":url"] !== undefined) gift.url = values[":url"];
        if (values[":notes"] !== undefined) gift.notes = values[":notes"];
        if (values[":quantity"] !== undefined) gift.quantity = values[":quantity"];
      }
      return gift || {};
    }
    if (request.operation === "PutItem") {
      data.writes.push(request);
      const item = { userId: request.key.userId, ...request.attributeValues };
      data.profiles[keyOf(request.key)] = item;
      return item;
    }
    if (request.operation === "BatchPutItem" || request.operation === "BatchDeleteItem") {
      data.writes.push(request);
      return { unprocessedItems: {} };
    }
    if (request.operation === "Invoke") {
      return { url: request.payload && request.payload.url, amazon: false, error: null };
    }
    return {};
  };
}

function giftWorld(overrides = {}) {
  const gift = {
    id: "gift-1",
    listId: "list-1",
    sk: "2026-01-01T00:00:00.000Z#gift-1",
    kind: "CUSTOM",
    title: "Wooden train",
    url: null,
    notes: "",
    quantity: 1,
    createdAt: "2026-01-01T00:00:00.000Z",
  };
  return {
    gift,
    data: {
      profiles: {},
      lists: {
        [keyOf({ id: "list-1" })]: {
          id: "list-1",
          ownerId: "ada",
          recipientId: "ada",
          managerIds: ["ada", "sam"],
          visibility: "PUBLIC",
          name: "Ada's list",
        },
      },
      gifts: [{ ...gift }],
      claims: [{ listId: "list-1", sk: "gift-1#1", giftId: "gift-1", slot: 1, status: "OPEN" }],
      writes: [],
      ...overrides,
    },
  };
}

function editArgs(extra = {}) {
  return {
    listId: "list-1",
    id: "gift-1",
    title: "Painted train",
    url: null,
    imageUrl: null,
    price: null,
    notes: "",
    quantity: 1,
    ...extra,
  };
}

const identity = {
  sub: "ada",
  claims: { email: "ada@example.com", name: "Ada" },
};

test("me returns a shaped profile when the row already exists", () => {
  const data = {
    profiles: {
      [keyOf({ userId: "ada" })]: {
        userId: "ada",
        displayName: "Ada Lovelace",
        email: "ada@example.com",
        avatarId: "fox",
      },
    },
    lists: {},
    gifts: [],
    claims: [],
  };
  const me = runPipeline("me", {}, memoryStore(data), identity);
  assert.deepEqual(me, {
    id: "ada",
    displayName: "Ada Lovelace",
    email: "ada@example.com",
    avatarId: "fox",
  });
});

test("me creates and shapes a profile when the row is missing", () => {
  const data = { profiles: {}, lists: {}, gifts: [], claims: [] };
  const me = runPipeline("me", {}, memoryStore(data), identity);
  assert.equal(me.id, "ada");
  assert.equal(me.displayName, "Ada");
  assert.equal(me.email, "ada@example.com");
  assert.equal(me.avatarId, rules.defaultAvatarId("ada"));
});

test("updateGift returns an owner gift view when quantity does not change", () => {
  const { gift, data } = giftWorld();
  const updated = runPipeline("updateGift", editArgs(), memoryStore(data), identity);
  const expected = ownerGiftView({ ...gift, title: "Painted train", listId: "list-1" }, [], false);
  assert.equal(updated.id, "gift-1");
  assert.equal(updated.title, "Painted train");
  assert.equal(updated.kind, "CUSTOM");
  assert.equal(updated.quantity, 1);
  assert.deepEqual(updated, expected);
});

test("a co-manager can edit a gift", () => {
  const { data } = giftWorld();
  const updated = runPipeline(
    "updateGift",
    editArgs(),
    memoryStore(data),
    { sub: "sam", claims: { email: "sam@example.com", name: "Sam" } },
  );
  assert.equal(updated.title, "Painted train");
  assert.equal(data.writes.some((write) => write.operation === "UpdateItem"), true);
});

test("updateGift can raise quantity and still return the owner gift view", () => {
  const { gift, data } = giftWorld();
  const updated = runPipeline("updateGift", editArgs({ quantity: 2 }), memoryStore(data), identity);
  const expected = ownerGiftView({ ...gift, title: "Painted train", quantity: 2, listId: "list-1" }, [], false);
  assert.equal(updated.quantity, 2);
  assert.deepEqual(updated, expected);
  assert.equal(data.writes.some((write) => write.operation === "BatchPutItem"), true);
});

for (const [name, caller, missing] of [
  ["another user", { sub: "bo", claims: { email: "bo@example.com", name: "Bo" } }, false],
  ["a signed-out caller", null, false],
  ["a missing list", identity, true],
]) {
  test("updateGift returns null and writes nothing for " + name, () => {
    const { data } = giftWorld(missing ? { lists: {} } : {});
    const updated = runPipeline("updateGift", editArgs(), memoryStore(data), caller);
    assert.equal(updated, null);
    assert.deepEqual(data.writes, []);
    assert.equal(data.gifts[0].title, "Wooden train");
  });
}

const OLD_PIPELINE = `import { util } from "@aws-appsync/utils";

export function request(ctx) {
  const claims = ctx.identity && ctx.identity.claims ? ctx.identity.claims : {};
  ctx.stash.userId = ctx.identity ? ctx.identity.sub : null;
  ctx.stash.email = claims.email || "";
  ctx.stash.givenName = claims.name || "";
  ctx.stash.associateTag = "tag-20";
  const field = ctx.info.fieldName;
  const shapes = {
    myList: "myList",
    revealList: "myList",
    guestList: "guest",
    shopList: "shop",
    friends: "friends",
    sendFriendRequest: "friends",
    acceptFriendRequest: "friends",
    declineFriendRequest: "friends",
    cancelFriendRequest: "friends",
    removeFriend: "friends",
    shoppingList: "shopping",
    myShoppingLists: "shoppingLists",
    renameShoppingList: "shopping",
    shoppingPerson: "shoppingPerson",
    askForIdeas: "ideas",
    askForShoppingIdeas: "ideas",
    receivedGifts: "received",
    previewProduct: "preview",
    startContribution: "checkout",
    startPayoutOnboarding: "checkout",
    startNextSeason: "shopping",
  };
  ctx.stash.shape = shapes[field] || "";
  if (ctx.args && ctx.args.giftId) ctx.stash.giftId = ctx.args.giftId;
  if (ctx.args && ctx.args.id && (field === "updateGift" || field === "deleteGift" || field === "rateGift")) {
    ctx.stash.giftId = ctx.args.id;
  }
  return {};
}

export function response(ctx) {
  const stash = ctx.stash;
  if (stash.shape === "myList") {
    if (!stash.list || stash.notFound) return null;
    return shapeMyList(stash.list, stash.gifts || [], stash.claims || [], stash.userId, stash.associateTag, stash.pokes || [], stash.profiles || {}, stash.contributions || []);
  }
  if (stash.shape === "guest") {
    if (stash.guestMissing) util.error("This list wasn't found.");
    if (!stash.list || stash.notFound) return null;
    return shapeGuestList(stash.list, stash.gifts || [], stash.claims || [], stash.associateTag, stash.profiles || {}, stash.contributions || []);
  }
  if (stash.shape === "shop") {
    if (!stash.list || stash.notFound) return null;
    return shapeShopperList(stash.list, stash.gifts || [], stash.claims || [], stash.userId, stash.friendIds || [], stash.associateTag, stash.pokes || [], stash.profiles || {}, stash.contributions || []);
  }
  if (stash.shape === "friends") return shapeFriends(stash.rows || [], stash.profiles || {});
  if (stash.shape === "shopping") {
    const selector = ctx.args && (ctx.args.id || ctx.args.shoppingListId);
    return shapeShopping(stash.rows || [], [], selector || stash.activeYear);
  }
  if (stash.shape === "shoppingLists") return shapeShoppingSummaries(stash.rows || []);
  if (stash.shape === "preview") {
    return stash.preview || { title: null, price: null, imageUrl: null, variantNote: null };
  }
  if (stash.shape === "checkout") return stash.checkout || null;
  if (stash.shape === "shoppingPerson") {
    return shapeShoppingPerson(stash.personId, stash.listId, stash.gifts || [], stash.claims || [], stash.userId, stash.associateTag, stash.pokes || [], stash.profiles || {}, stash.contributions || [], stash.personLists || []);
  }
  if (stash.shape === "ideas") {
    return stash.ideaResult || { ideas: [], message: "Ideas are unavailable right now." };
  }
  if (stash.shape === "received") return stash.received || [];
  if (ctx.info.fieldName === "me") {
    if (stash.result) return stash.result;
    if (!stash.profile) return null;
    return profileView(stash.profile, stash.userId, stash.email, stash.givenName);
  }
  if (ctx.info.fieldName === "updateGift") {
    if (stash.result !== undefined) return stash.result;
    if (!stash.currentGift) return null;
    return ownerGiftView(stash.currentGift, [], false);
  }
  if (stash.result !== undefined) return stash.result;
  return null;
}
`;

function loadOldPipeline() {
  let source = OLD_PIPELINE.replace(/import\s+\{[^}]+\}\s+from\s+"@aws-appsync\/utils";\s*/g, "");
  source = source.replace(/export function /g, "function ");
  const util = {
    error(message) {
      const error = new Error(message);
      error.name = "AppSyncError";
      throw error;
    },
  };
  const names = Object.keys(rules);
  const values = names.map((name) => rules[name]);
  return new Function("util", ...names, source + "\nreturn { request: request, response: response };")(util, ...values);
}

function pipelineCtx(type, field, stash) {
  return {
    args: { id: "list-1", giftId: "g1", shoppingListId: "primary" },
    stash: { ...stash },
    identity: { sub: "ada", claims: { email: "ada@example.com", name: "Ada" } },
    info: { fieldName: field, parentTypeName: type },
    result: null,
    prev: { result: null },
  };
}

test("each field pipeline matches the old shared pipeline request and response", () => {
  const oldPipeline = loadOldPipeline();
  const list = {
    id: "list-1",
    ownerId: "ada",
    recipientId: "ada",
    managerIds: ["ada"],
    visibility: "PUBLIC",
    name: "Ada",
  };
  const scenarios = [
    {},
    { result: { ok: true } },
    { notFound: true, list: null },
    { guestMissing: true },
    {
      list,
      gifts: [],
      claims: [],
      userId: "ada",
      associateTag: "tag-20",
      pokes: [],
      profiles: {},
      contributions: [],
      friendIds: [],
      rows: [],
      activeYear: 2026,
      personId: "p1",
      listId: "primary",
      personLists: [],
    },
    { preview: { title: "x", price: null, imageUrl: null, variantNote: null } },
    { checkout: { url: "https://pay.example" } },
    { ideaResult: { ideas: [], message: null } },
    { received: [] },
    { profile: { displayName: "Ada", email: "ada@example.com", avatarId: null }, userId: "ada", email: "ada@example.com", givenName: "Ada" },
    { currentGift: { id: "g1", kind: "CUSTOM", title: "Train", url: null, notes: "", quantity: 1, createdAt: "2026-01-01T00:00:00.000Z" } },
  ];
  for (const key of Object.keys(manifest.pipelines)) {
    const [type, field] = key.split(".");
    const next = loadResolver("pipeline." + key);
    for (const stash of scenarios) {
      const beforeCtx = pipelineCtx(type, field, {});
      const afterCtx = pipelineCtx(type, field, {});
      oldPipeline.request(beforeCtx);
      next.request(afterCtx);
      assert.equal(afterCtx.stash.shape, beforeCtx.stash.shape, key + " shape");
      assert.deepEqual(afterCtx.stash, beforeCtx.stash, key + " request");
      Object.assign(beforeCtx.stash, stash);
      Object.assign(afterCtx.stash, stash);
      let beforeValue;
      let afterValue;
      let beforeError;
      let afterError;
      try {
        beforeValue = oldPipeline.response(beforeCtx);
      } catch (error) {
        beforeError = error.message;
      }
      try {
        afterValue = next.response(afterCtx);
      } catch (error) {
        afterError = error.message;
      }
      assert.equal(afterError, beforeError, key + " error");
      assert.deepEqual(afterValue, beforeValue, key + " response");
    }
  }
});
