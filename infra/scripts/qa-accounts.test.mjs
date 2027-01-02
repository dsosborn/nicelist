import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  PERSONAS,
  createFromEnv,
  friendshipItem,
  friendshipPairs,
  main,
  maskEmail,
  modeFromEnv,
  passwordProblem,
  pendingKeys,
  subsFromEnv,
} from "./qa-accounts.mjs";
import roleGrants from "./qa-accounts-roles.json" with { type: "json" };

const password = "ExamplePass1";

function env(overrides = {}) {
  return {
    QA_ACCOUNT_PASSWORD: password,
    QA_ACCOUNTS_MODE: "reset",
    QA_PARENT_SUB: "sub-parent",
    QA_RELATIVE_SUB: "sub-relative",
    QA_OWNER_SUB: "sub-owner",
    ...overrides,
  };
}

const USERNAMES = {
  parent: "11111111-1111-4111-8111-111111111111",
  relative: "22222222-2222-4222-8222-222222222222",
  owner: "33333333-3333-4333-8333-333333333333",
  real: "44444444-4444-4444-8444-444444444444",
  existing: "55555555-5555-4555-8555-555555555555",
  google: "66666666-6666-4666-8666-666666666666",
};

const qaUsers = {
  [USERNAMES.parent]: {
    sub: "sub-parent",
    email: "parent@example.com",
    groups: ["qa"],
  },
  [USERNAMES.relative]: {
    sub: "sub-relative",
    email: "relative@example.com",
    groups: ["qa"],
  },
  [USERNAMES.owner]: {
    sub: "sub-owner",
    email: "owner@example.com",
    groups: ["qa"],
  },
};

test("password checks do not repeat the password", () => {
  assert.equal(passwordProblem(""), "QA_ACCOUNT_PASSWORD is not set.");
  assert.equal(passwordProblem("short1A").includes("short1A"), false);
  assert.match(passwordProblem("short1A"), /at least 8/);
  assert.match(passwordProblem("longpassword"), /uppercase/);
  assert.equal(passwordProblem(password), "");
});

test("mode must be an exact audit, reset, or create value", () => {
  assert.equal(modeFromEnv({ QA_ACCOUNTS_MODE: "reset" }), "reset");
  assert.equal(modeFromEnv({ QA_ACCOUNTS_MODE: "create" }), "create");
  assert.equal(modeFromEnv({ QA_ACCOUNTS_MODE: "audit" }), "audit");
  assert.throws(() => modeFromEnv({}), /must be reset, create, or audit/);
  assert.throws(() => modeFromEnv({ QA_ACCOUNTS_MODE: "RESET" }), /must be reset, create, or audit/);
  assert.throws(() => modeFromEnv({ QA_ACCOUNTS_MODE: " reset" }), /must be reset, create, or audit/);
});

test("reset uses pinned Cognito user ids and create normalizes email", () => {
  const accounts = subsFromEnv(env());
  assert.deepEqual(
    accounts.map((account) => account.sub),
    ["sub-parent", "sub-relative", "sub-owner"],
  );
  assert.deepEqual(
    accounts.map((account) => account.displayName),
    PERSONAS.map((persona) => persona.displayName),
  );
  assert.throws(() => subsFromEnv(env({ QA_OWNER_SUB: "sub-parent" })), /different/);
  assert.throws(() => subsFromEnv(env({ QA_RELATIVE_SUB: "" })), /QA_RELATIVE_SUB/);
  const created = createFromEnv({
    QA_CREATE_PERSONA: "parent",
    QA_CREATE_EMAIL: " Parent@Example.com ",
  });
  assert.equal(created.email, "parent@example.com");
  assert.equal(maskEmail("Parent@Example.com"), "P@Example.com");
});

test("friendship seed covers each pair in both directions and clears pending requests", () => {
  const accounts = subsFromEnv(env()).map((account) => ({
    ...account,
    displayName: account.displayName,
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

function withFakeAws(users, run, overrides = {}, options = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "qa-aws-"));
  const stateFile = path.join(dir, "state.json");
  const logFile = path.join(dir, "calls.json");
  const profiles = options.profiles || Object.values(users).map((user) => String(user.email || "").toLowerCase());
  fs.writeFileSync(
    stateFile,
    JSON.stringify({
      users,
      group: options.group !== false,
      profiles,
      profileRows: options.profileRows || {},
      changeEmail: !!options.changeEmail,
    }),
  );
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
const specIndex = args.indexOf("--cli-input-json");
const spec = specIndex >= 0 ? args[specIndex + 1] : "";
const body = spec.startsWith("file://") ? JSON.parse(fs.readFileSync(spec.slice(7), "utf8")) : null;
const recorded = body && body.Username ? args.concat(["Username=" + body.Username]) : args.slice();
const keyIndex = args.indexOf("--key");
const itemIndex = args.indexOf("--item");
if (keyIndex >= 0) recorded.push("UserId=" + JSON.parse(args[keyIndex + 1]).userId.S);
if (itemIndex >= 0) recorded.push("UserId=" + JSON.parse(args[itemIndex + 1]).userId.S);
const valuesIndex = args.indexOf("--expression-attribute-values");
if (valuesIndex >= 0) {
  const values = JSON.parse(args[valuesIndex + 1]);
  if (values[":emailLower"]) recorded.push("EmailLower=" + values[":emailLower"].S);
}
calls.push(recorded);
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
const entries = () => Object.entries(state.users).map(([username, user]) => ({ username, ...user }));
const userOf = (username) => state.users[username];
const asCognito = (username, user) => ({
  Username: username,
  Attributes: [
    { Name: "sub", Value: user.sub },
    { Name: "email", Value: user.email || username },
  ],
  UserAttributes: [
    { Name: "sub", Value: user.sub },
    { Name: "email", Value: user.email || username },
  ],
});
const filterUsers = (filter) => {
  const match = /^(\\w+) = "(.*)"$/.exec(filter || "");
  if (!match) return entries();
  const [, field, value] = match;
  return entries().filter((user) => {
    if (field === "sub") return user.sub === value;
    if (field === "email") return (user.email || user.username) === value;
    return false;
  });
};
const command = args[1];
if (command === "list-user-pools") {
  process.stdout.write(JSON.stringify({ UserPools: [{ Name: "nicelist-user-pool", Id: "pool-1" }] }));
} else if (command === "list-users") {
  const users = filterUsers(flag("--filter")).map((user) => asCognito(user.username, user));
  process.stdout.write(JSON.stringify({ Users: users }));
  if (state.changeEmail && String(flag("--filter")).startsWith("sub = ")) {
    for (const user of Object.values(state.users)) {
      user.email = "changed-" + user.sub + "@example.com";
    }
    state.users["44444444-4444-4444-8444-444444444444"] = {
      sub: "sub-real",
      email: "parent@example.com",
      groups: [],
    };
    save();
  }
} else if (command === "list-users-in-group") {
  const users = entries()
    .filter((user) => (user.groups || []).includes(flag("--group-name")))
    .map((user) => asCognito(user.username, user));
  process.stdout.write(JSON.stringify({ Users: users }));
} else if (command === "admin-get-user") {
  const user = userOf(flag("--username"));
  if (!user) fail("UserNotFoundException");
  process.stdout.write(JSON.stringify(asCognito(flag("--username"), user)));
} else if (command === "admin-list-groups-for-user") {
  const user = userOf(flag("--username"));
  if (!user) fail("UserNotFoundException");
  process.stdout.write(JSON.stringify({ Groups: (user.groups || []).map((GroupName) => ({ GroupName })) }));
} else if (command === "admin-create-user") {
  const body = input();
  const email = ((body.UserAttributes || []).find((item) => item.Name === "email") || {}).Value || body.Username;
  if (userOf(body.Username) || entries().some((user) => (user.email || "") === email)) {
    fail("UsernameExistsException");
  }
  const username = "77777777-7777-4777-8777-777777777777";
  const sub = "88888888-8888-4888-8888-888888888888";
  state.users[username] = { sub, email, groups: [] };
  save();
  process.stdout.write(JSON.stringify({ User: asCognito(username, state.users[username]) }));
} else if (command === "admin-update-user-attributes") {
  const body = input();
  if (!userOf(body.Username)) fail("UserNotFoundException");
  const names = (body.UserAttributes || []).map((item) => item.Name);
  if (names.includes("email") || names.includes("email_verified")) fail("reset must not change email");
} else if (command === "admin-set-user-password") {
  const body = input();
  if (!userOf(body.Username)) fail("UserNotFoundException");
} else if (command === "query") {
  const values = JSON.parse(flag("--expression-attribute-values") || "{}");
  const email = values[":email"] && values[":email"].S;
  const items = (state.profiles || []).filter((value) => value === email).map((value) => ({ emailLower: { S: value } }));
  process.stdout.write(JSON.stringify({ Items: items }));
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
} else if (command === "update-item") {
  const key = JSON.parse(flag("--key"));
  const values = JSON.parse(flag("--expression-attribute-values") || "{}");
  const expression = flag("--update-expression");
  const row = state.profileRows[key.userId.S] || {};
  if (expression.includes("emailLower = if_not_exists(emailLower, :emailLower)")) {
    if (!row.emailLower) row.emailLower = values[":emailLower"].S;
  } else if (expression.includes("emailLower = :emailLower")) {
    row.emailLower = values[":emailLower"].S;
  }
  state.profileRows[key.userId.S] = row;
  save();
} else if (command === "delete-item" || command === "put-item") {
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
    QA_ACCOUNTS_MODE: process.env.QA_ACCOUNTS_MODE,
    QA_PARENT_SUB: process.env.QA_PARENT_SUB,
    QA_RELATIVE_SUB: process.env.QA_RELATIVE_SUB,
    QA_OWNER_SUB: process.env.QA_OWNER_SUB,
    QA_CREATE_PERSONA: process.env.QA_CREATE_PERSONA,
    QA_CREATE_EMAIL: process.env.QA_CREATE_EMAIL,
    QA_USER_POOL_NAME: process.env.QA_USER_POOL_NAME,
    QA_USER_POOL_ID: process.env.QA_USER_POOL_ID,
    PARENT_EMAIL: process.env.PARENT_EMAIL,
    RELATIVE_EMAIL: process.env.RELATIVE_EMAIL,
    OWNER_EMAIL: process.env.OWNER_EMAIL,
  };
  process.env.PATH = `${dir}${path.delimiter}${previousPath}`;
  Object.assign(process.env, env(overrides));
  delete process.env.QA_USER_POOL_NAME;
  if (!overrides.QA_USER_POOL_ID) delete process.env.QA_USER_POOL_ID;
  const logs = [];
  const originalLog = console.log;
  const originalWrite = process.stdout.write.bind(process.stdout);
  console.log = (...args) => {
    logs.push(args.map(String).join(" "));
  };
  process.stdout.write = (chunk, encoding, callback) => {
    logs.push(String(chunk));
    if (typeof encoding === "function") return encoding();
    if (typeof callback === "function") callback();
    return true;
  };
  try {
    return run({
      calls: () => JSON.parse(fs.readFileSync(logFile, "utf8")),
      writes: () =>
        JSON.parse(fs.readFileSync(logFile, "utf8")).filter((args) => WRITE_COMMANDS.has(args[1])),
      users: () => JSON.parse(fs.readFileSync(stateFile, "utf8")).users,
      profileRows: () => JSON.parse(fs.readFileSync(stateFile, "utf8")).profileRows,
      logs: () => logs.join(""),
    });
  } finally {
    console.log = originalLog;
    process.stdout.write = originalWrite;
    process.env.PATH = previousPath;
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test("a reset by sub succeeds", () => {
  withFakeAws(qaUsers, ({ writes, logs }) => {
    main();
    assert.equal(writes().filter((args) => args[1] === "admin-update-user-attributes").length, 3);
    assert.equal(writes().filter((args) => args[1] === "admin-set-user-password").length, 3);
    assert.equal(writes().some((args) => args[1] === "admin-create-user"), false);
    assert.equal(writes().some((args) => args[1] === "admin-add-user-to-group"), false);
    assert.equal(logs().includes("parent@example.com"), false);
    assert.equal(logs().includes("relative@example.com"), false);
    assert.equal(logs().includes("owner@example.com"), false);
  });
});

test("an unset sub is refused with zero writes", () => {
  withFakeAws(qaUsers, ({ writes }) => {
    assert.throws(() => main(), /QA_PARENT_SUB is not set/);
    assert.deepEqual(writes(), []);
  }, { QA_PARENT_SUB: "" });
});

test("a non-qa sub is refused with zero writes", () => {
  withFakeAws(
    {
      ...qaUsers,
      [USERNAMES.relative]: {
        sub: "sub-relative",
        email: "relative@example.com",
        groups: [],
      },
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

test("an email swap cannot redirect a reset", () => {
  withFakeAws(
    {
      ...qaUsers,
      [USERNAMES.real]: {
        sub: "sub-real",
        email: "real-person@example.com",
        groups: [],
      },
    },
    ({ calls, writes, users }) => {
      main();
      assert.equal(writes().filter((args) => args[1] === "admin-set-user-password").length, 3);
      assert.equal(
        calls().some((args) => args.includes("real-person@example.com") || args.includes(USERNAMES.real)),
        false,
      );
      assert.equal(
        calls().some((args) => args[1] === "list-users" && args.includes('sub = "sub-parent"')),
        true,
      );
      assert.equal(users()[USERNAMES.real].groups.includes("qa"), false);
      assert.deepEqual(users()[USERNAMES.parent].groups, ["qa"]);
    },
    {
      PARENT_EMAIL: "real-person@example.com",
      RELATIVE_EMAIL: "real-person@example.com",
      OWNER_EMAIL: "real-person@example.com",
    },
  );
});

test("create refuses an existing email regardless of case", () => {
  withFakeAws(
    {
      [USERNAMES.existing]: {
        sub: "sub-existing",
        email: "Parent@Example.com",
        groups: [],
      },
    },
    ({ writes, logs }) => {
      assert.throws(() => main(), (error) => {
        assert.match(error.message, /already has an account/);
        assert.equal(error.message.includes("parent@example.com"), false);
        assert.equal(error.message.includes("Parent@Example.com"), false);
        return true;
      });
      assert.deepEqual(writes(), []);
      assert.equal(logs().includes("Parent@Example.com"), false);
    },
    {
      QA_ACCOUNTS_MODE: "create",
      QA_CREATE_PERSONA: "parent",
      QA_CREATE_EMAIL: "parent@example.com",
    },
  );
});

test("create refuses an existing federated email", () => {
  withFakeAws(
    {
      [USERNAMES.google]: {
        sub: "sub-google",
        email: "taken@example.com",
        groups: [],
      },
    },
    ({ writes }) => {
      assert.throws(() => main(), /already has an account/);
      assert.deepEqual(writes(), []);
    },
    {
      QA_ACCOUNTS_MODE: "create",
      QA_CREATE_PERSONA: "owner",
      QA_CREATE_EMAIL: "Taken@Example.com",
    },
  );
});

test("audit makes zero writes and masks emails", () => {
  withFakeAws(
    {
      ...qaUsers,
      [USERNAMES.real]: {
        sub: "sub-real",
        email: "real-person@example.com",
        groups: ["qa"],
      },
    },
    ({ writes, logs }) => {
      main();
      assert.deepEqual(writes(), []);
      const output = logs();
      assert.match(output, /sub-parent p@example.com/);
      assert.match(output, /sub-real r@example.com/);
      assert.equal(output.includes("parent@example.com"), false);
      assert.equal(output.includes("real-person@example.com"), false);
    },
    { QA_ACCOUNTS_MODE: "audit", QA_ACCOUNT_PASSWORD: "" },
  );
});

test("create refuses an email already stored on a profile", () => {
  withFakeAws(
    {},
    ({ writes }) => {
      assert.throws(() => main(), /already has an account/);
      assert.deepEqual(writes(), []);
    },
    {
      QA_ACCOUNTS_MODE: "create",
      QA_CREATE_PERSONA: "parent",
      QA_CREATE_EMAIL: "Parent@Example.com",
    },
    { profiles: ["parent@example.com"] },
  );
});

test("create takes the sub from AdminCreateUser and does not look the user up by email", () => {
  withFakeAws(
    {},
    ({ calls, logs }) => {
      main();
      assert.equal(calls().some((args) => args[1] === "admin-get-user"), false);
      assert.match(logs(), /88888888-8888-4888-8888-888888888888/);
      assert.equal(
        calls().some(
          (args) =>
            (args[1] === "admin-set-user-password" || args[1] === "admin-add-user-to-group") &&
            args.includes("parent@example.com"),
        ),
        false,
      );
    },
    {
      QA_ACCOUNTS_MODE: "create",
      QA_CREATE_PERSONA: "parent",
      QA_CREATE_EMAIL: "parent@example.com",
    },
  );
});

test("an email change mid-run still resets the pinned sub", () => {
  withFakeAws(
    qaUsers,
    ({ calls, writes, users }) => {
      main();
      const qaUsernames = new Set([USERNAMES.parent, USERNAMES.relative, USERNAMES.owner]);
      const qaSubs = new Set(["sub-parent", "sub-relative", "sub-owner"]);
      for (const args of writes()) {
        const username = (args.find((part) => String(part).startsWith("Username=")) || "").slice(9);
        const userId = (args.find((part) => String(part).startsWith("UserId=")) || "").slice(7);
        if (username) assert.equal(qaUsernames.has(username), true);
        if (userId) assert.equal(qaSubs.has(userId), true);
        assert.equal(Boolean(username || userId), true);
      }
      assert.equal(
        calls().some((args) => args.includes(USERNAMES.real) || args.includes("sub-real")),
        false,
      );
      assert.equal(users()[USERNAMES.parent].email, "changed-sub-parent@example.com");
      assert.equal(users()[USERNAMES.real].email, "parent@example.com");
      assert.deepEqual(users()[USERNAMES.real].groups, []);
    },
    {},
    { changeEmail: true },
  );
});

const COMMAND_ACTIONS = {
  "list-users": "cognito-idp:ListUsers",
  "list-users-in-group": "cognito-idp:ListUsersInGroup",
  "admin-list-groups-for-user": "cognito-idp:AdminListGroupsForUser",
  "get-group": "cognito-idp:GetGroup",
  "create-group": "cognito-idp:CreateGroup",
  "admin-create-user": "cognito-idp:AdminCreateUser",
  "admin-set-user-password": "cognito-idp:AdminSetUserPassword",
  "admin-update-user-attributes": "cognito-idp:AdminUpdateUserAttributes",
  "admin-add-user-to-group": "cognito-idp:AdminAddUserToGroup",
  "update-item": "dynamodb:UpdateItem",
  query: "dynamodb:Query",
  "delete-item": "dynamodb:DeleteItem",
  "put-item": "dynamodb:PutItem",
};

function allowedActions(grant) {
  return [...grant.cognito_actions, ...grant.dynamodb.flatMap((item) => item.actions)].sort();
}

test("each mode's AWS calls match that role's grants", () => {
  const cases = [
    { mode: "audit", role: "audit", users: qaUsers, overrides: { QA_ACCOUNTS_MODE: "audit", QA_ACCOUNT_PASSWORD: "" } },
    { mode: "reset", role: "accounts", users: qaUsers, overrides: { QA_ACCOUNTS_MODE: "reset" } },
    {
      mode: "create",
      role: "create",
      users: {},
      overrides: {
        QA_ACCOUNTS_MODE: "create",
        QA_CREATE_PERSONA: "parent",
        QA_CREATE_EMAIL: "parent@example.com",
      },
      options: { group: false },
    },
  ];
  for (const item of cases) {
    withFakeAws(
      item.users,
      ({ calls }) => {
        main();
        const used = [
          ...new Set(
            calls().map((args) => {
              const action = COMMAND_ACTIONS[args[1]];
              assert.ok(action, `${item.mode} made unmapped aws ${args[1]}`);
              return action;
            }),
          ),
        ].sort();
        assert.deepEqual(used, allowedActions(roleGrants[item.role]));
      },
      { ...item.overrides, QA_USER_POOL_ID: "pool-1" },
      item.options || {},
    );
  }
});

test("reset writes a normalized emailLower when it creates a missing profile", () => {
  withFakeAws(
    {
      ...qaUsers,
      [USERNAMES.parent]: {
        sub: "sub-parent",
        email: "Parent@Example.com",
        groups: ["qa"],
      },
    },
    ({ calls }) => {
      main();
      const lowers = calls()
        .filter((args) => args[1] === "update-item")
        .map((args) => (args.find((part) => String(part).startsWith("EmailLower=")) || "").slice(11))
        .sort();
      assert.deepEqual(lowers, ["owner@example.com", "parent@example.com", "relative@example.com"]);
    },
  );
});

test("reset does not overwrite an existing profile emailLower", () => {
  withFakeAws(
    {
      ...qaUsers,
      [USERNAMES.parent]: {
        sub: "sub-parent",
        email: "Parent@Example.com",
        groups: ["qa"],
      },
    },
    ({ profileRows }) => {
      main();
      assert.equal(profileRows()["sub-parent"].emailLower, "kept@example.com");
      assert.equal(profileRows()["sub-relative"].emailLower, "relative@example.com");
    },
    {},
    { profileRows: { "sub-parent": { emailLower: "kept@example.com" } } },
  );
});
