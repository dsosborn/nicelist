import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  PERSONAS,
  accountsFromEnv,
  friendshipItem,
  friendshipPairs,
  main,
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

const WRITE_COMMANDS = new Set([
  "admin-create-user",
  "admin-update-user-attributes",
  "admin-set-user-password",
  "admin-add-user-to-group",
  "create-group",
  "update-item",
  "delete-item",
  "put-item",
]);

function withFakeAws(users, run) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "qa-aws-"));
  const stateFile = path.join(dir, "state.json");
  const logFile = path.join(dir, "calls.json");
  fs.writeFileSync(stateFile, JSON.stringify({ users, group: false }));
  fs.writeFileSync(logFile, "[]");
  const awsPath = path.join(dir, "aws");
  fs.writeFileSync(
    awsPath,
    `#!/usr/bin/env node
const fs = require("node:fs");
const stateFile = ${JSON.stringify(stateFile)};
const logFile = ${JSON.stringify(logFile)};
const args = process.argv.slice(2);
const calls = JSON.parse(fs.readFileSync(logFile, "utf8"));
calls.push(args);
fs.writeFileSync(logFile, JSON.stringify(calls));
const state = JSON.parse(fs.readFileSync(stateFile, "utf8"));
const save = () => fs.writeFileSync(stateFile, JSON.stringify(state));
const flag = (name) => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : "";
};
const input = () => {
  const spec = flag("--cli-input-json");
  return spec.startsWith("file://") ? JSON.parse(fs.readFileSync(spec.slice(7), "utf8")) : {};
};
const fail = (code) => {
  process.stderr.write(code);
  process.exit(1);
};
const userOf = (username) => state.users[username];
const command = args[1];
if (command === "list-user-pools") {
  process.stdout.write(JSON.stringify({ UserPools: [{ Name: "nicelist-user-pool", Id: "pool-1" }] }));
} else if (command === "admin-get-user") {
  const user = userOf(flag("--username"));
  if (!user) fail("UserNotFoundException");
  process.stdout.write(JSON.stringify({
    Username: flag("--username"),
    UserAttributes: [{ Name: "sub", Value: user.sub }],
  }));
} else if (command === "admin-list-groups-for-user") {
  const user = userOf(flag("--username"));
  if (!user) fail("UserNotFoundException");
  process.stdout.write(JSON.stringify({ Groups: (user.groups || []).map((GroupName) => ({ GroupName })) }));
} else if (command === "admin-create-user") {
  const body = input();
  if (userOf(body.Username)) fail("UsernameExistsException");
  state.users[body.Username] = { sub: "sub-" + body.Username, groups: [] };
  save();
  process.stdout.write(JSON.stringify({ User: { Username: body.Username } }));
} else if (command === "admin-update-user-attributes" || command === "admin-set-user-password") {
  const body = input();
  if (!userOf(body.Username)) fail("UserNotFoundException");
} else if (command === "get-group") {
  if (!state.group) fail("ResourceNotFoundException");
  process.stdout.write(JSON.stringify({ Group: { GroupName: "qa" } }));
} else if (command === "create-group") {
  state.group = true;
  save();
} else if (command === "admin-add-user-to-group") {
  const user = userOf(flag("--username"));
  if (!user) fail("UserNotFoundException");
  user.groups = Array.from(new Set([...(user.groups || []), flag("--group-name")]));
  save();
} else if (command === "update-item" || command === "delete-item" || command === "put-item") {
  // recorded above
} else {
  fail("unexpected " + command);
}
`,
  );
  fs.chmodSync(awsPath, 0o755);
  const previousPath = process.env.PATH;
  const previous = {
    QA_ACCOUNT_PASSWORD: process.env.QA_ACCOUNT_PASSWORD,
    PARENT_EMAIL: process.env.PARENT_EMAIL,
    RELATIVE_EMAIL: process.env.RELATIVE_EMAIL,
    OWNER_EMAIL: process.env.OWNER_EMAIL,
    QA_USER_POOL_NAME: process.env.QA_USER_POOL_NAME,
  };
  process.env.PATH = `${dir}${path.delimiter}${previousPath}`;
  Object.assign(process.env, env());
  delete process.env.QA_USER_POOL_NAME;
  try {
    return run({
      calls: () => JSON.parse(fs.readFileSync(logFile, "utf8")),
      writes: () =>
        JSON.parse(fs.readFileSync(logFile, "utf8")).filter((args) => WRITE_COMMANDS.has(args[1])),
      users: () => JSON.parse(fs.readFileSync(stateFile, "utf8")).users,
    });
  } finally {
    process.env.PATH = previousPath;
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test("a new user is created", () => {
  withFakeAws({}, ({ calls, writes, users }) => {
    main();
    assert.deepEqual(Object.keys(users()).sort(), [
      "owner@example.com",
      "parent@example.com",
      "relative@example.com",
    ]);
    assert.equal(writes().filter((args) => args[1] === "admin-create-user").length, 3);
    assert.equal(
      writes().some((args) => args[1] === "admin-update-user-attributes"),
      false,
    );
    assert.equal(calls().some((args) => args[1] === "admin-list-groups-for-user"), false);
  });
});

test("an existing QA-group user is reset", () => {
  withFakeAws(
    {
      "parent@example.com": { sub: "sub-parent", groups: ["qa"] },
      "relative@example.com": { sub: "sub-relative", groups: ["qa"] },
      "owner@example.com": { sub: "sub-owner", groups: ["qa"] },
    },
    ({ writes }) => {
      main();
      assert.equal(writes().filter((args) => args[1] === "admin-update-user-attributes").length, 3);
      assert.equal(writes().filter((args) => args[1] === "admin-set-user-password").length, 3);
    },
  );
});

test("an existing non-QA user is refused with no writes", () => {
  withFakeAws(
    {
      "relative@example.com": { sub: "sub-real", groups: [] },
    },
    ({ writes }) => {
      assert.throws(() => main(), (error) => {
        assert.match(error.message, /Refusing to reset relative/);
        assert.equal(error.message.includes("relative@example.com"), false);
        return true;
      });
      assert.deepEqual(writes(), []);
    },
  );
});
