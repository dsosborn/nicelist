import assert from "node:assert/strict";
import test from "node:test";
import {
  PERSONAS,
  accountsFromEnv,
  friendshipItem,
  friendshipPairs,
  passwordProblem,
  pendingKeys,
} from "./qa-accounts.mjs";

const password = "ExamplePass1";

function env(overrides = {}) {
  return {
    QA_ACCOUNT_PASSWORD: password,
    PARENT_EMAIL: "parent@example.com",
    RELATIVE_EMAIL: "relative@example.com",
    OWNER_EMAIL: "owner@example.com",
    ...overrides,
  };
}

test("password checks do not repeat the password", () => {
  assert.equal(passwordProblem(""), "QA_ACCOUNT_PASSWORD is not set.");
  assert.equal(passwordProblem("short1A").includes("short1A"), false);
  assert.match(passwordProblem("short1A"), /at least 8/);
  assert.match(passwordProblem("longpassword"), /uppercase/);
  assert.equal(passwordProblem(password), "");
});

test("account emails are required, distinct, and lowercased", () => {
  const accounts = accountsFromEnv(env({ PARENT_EMAIL: " Parent@Example.com " }));
  assert.deepEqual(
    accounts.map((account) => account.email),
    ["parent@example.com", "relative@example.com", "owner@example.com"],
  );
  assert.deepEqual(
    accounts.map((account) => account.displayName),
    PERSONAS.map((persona) => persona.displayName),
  );
  assert.throws(() => accountsFromEnv(env({ OWNER_EMAIL: "parent@example.com" })), /different/);
  assert.throws(() => accountsFromEnv(env({ RELATIVE_EMAIL: "not-an-email" })), /RELATIVE_EMAIL/);
});

test("friendship seed covers each pair in both directions and clears pending requests", () => {
  const accounts = accountsFromEnv(env()).map((account, index) => ({
    ...account,
    sub: `sub-${index}`,
  }));
  const pairs = friendshipPairs(accounts);
  assert.equal(pairs.length, 3);
  const [parent, relative] = pairs[0];
  const item = friendshipItem(parent, relative, "2026-12-16T00:00:00.000Z");
  assert.equal(item.userId.S, parent.sub);
  assert.equal(item.sk.S, `FRIEND#${relative.sub}`);
  assert.equal(item.otherId.S, relative.sub);
  assert.equal(item.name.S, "QA Relative");
  assert.equal(item.kind.S, "FRIEND");
  assert.deepEqual(
    pendingKeys(parent, relative).map((key) => key.sk.S),
    [`FRIEND_OUT#${relative.sub}`, `FRIEND_IN#${relative.sub}`],
  );
});
