import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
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
  assert.equal(me.avatarId, null);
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
