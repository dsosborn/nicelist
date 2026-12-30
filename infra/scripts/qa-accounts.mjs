import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const PROD_POOL_NAME = "nicelist-user-pool";
export const PROFILES_TABLE = "nicelist-profiles";
export const RELATIONSHIPS_TABLE = "nicelist-relationships";
export const QA_GROUP = "qa";

export const PERSONAS = [
  { key: "parent", env: "PARENT_EMAIL", displayName: "QA Parent" },
  { key: "relative", env: "RELATIVE_EMAIL", displayName: "QA Relative" },
  { key: "owner", env: "OWNER_EMAIL", displayName: "QA Owner" },
];

export function passwordProblem(password) {
  if (!password) return "QA_ACCOUNT_PASSWORD is not set.";
  if (password.length < 8) return "QA_ACCOUNT_PASSWORD must be at least 8 characters.";
  if (!/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/[0-9]/.test(password)) {
    return "QA_ACCOUNT_PASSWORD must include an uppercase letter, a lowercase letter, and a number.";
  }
  return "";
}

export function accountsFromEnv(env) {
  const problem = passwordProblem(env.QA_ACCOUNT_PASSWORD || "");
  if (problem) throw new Error(problem);
  const accounts = PERSONAS.map((persona) => {
    const email = String(env[persona.env] || "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error(`${persona.env} must be an email address.`);
    }
    return { ...persona, email };
  });
  if (new Set(accounts.map((account) => account.email)).size !== accounts.length) {
    throw new Error("The three QA emails must be different.");
  }
  return accounts;
}

export function friendshipPairs(accounts) {
  const pairs = [];
  for (let i = 0; i < accounts.length; i += 1) {
    for (let j = i + 1; j < accounts.length; j += 1) {
      pairs.push([accounts[i], accounts[j]]);
    }
  }
  return pairs;
}

export function profileKey(userId) {
  return { userId: { S: userId } };
}

export function friendshipItem(user, other, createdAt) {
  return {
    userId: { S: user.sub },
    sk: { S: `FRIEND#${other.sub}` },
    kind: { S: "FRIEND" },
    otherId: { S: other.sub },
    name: { S: other.displayName },
    createdAt: { S: createdAt },
  };
}

export function pendingKeys(user, other) {
  return [`FRIEND_OUT#${other.sub}`, `FRIEND_IN#${other.sub}`].map((sk) => ({
    userId: { S: user.sub },
    sk: { S: sk },
  }));
}

function redact(text, secret) {
  if (!secret) return text || "";
  return String(text || "").split(secret).join("[redacted]");
}

function aws(args, secret) {
  const result = spawnSync("aws", args, { encoding: "utf8" });
  if (result.error) {
    throw new Error(`Could not run aws ${args[1] || args[0]}.`);
  }
  if (result.status !== 0) {
    const detail = redact(result.stderr, secret).trim();
    const error = new Error(detail || `aws ${args[1] || args[0]} failed`);
    error.stderr = detail;
    throw error;
  }
  return result.stdout;
}

function awsJson(args, secret) {
  const out = aws(args, secret).trim();
  return out ? JSON.parse(out) : {};
}

function allow(fn, code) {
  try {
    return fn();
  } catch (error) {
    if (String(error.stderr || error.message).includes(code)) return null;
    throw error;
  }
}

function writeJson(dir, name, value) {
  const file = path.join(dir, name);
  fs.writeFileSync(file, JSON.stringify(value), { mode: 0o600 });
  return file;
}

function findPoolId(secret) {
  let token = "";
  do {
    const args = ["cognito-idp", "list-user-pools", "--max-results", "60", "--output", "json"];
    if (token) args.push("--next-token", token);
    const page = awsJson(args, secret);
    const found = (page.UserPools || []).find((pool) => pool.Name === PROD_POOL_NAME);
    if (found) return found.Id;
    token = page.NextToken || "";
  } while (token);
  throw new Error(`Production user pool ${PROD_POOL_NAME} was not found.`);
}

function attribute(user, name) {
  const found = (user.UserAttributes || []).find((item) => item.Name === name);
  return found ? found.Value : "";
}

function existingUser(poolId, username, secret) {
  return allow(
    () =>
      awsJson(
        [
          "cognito-idp",
          "admin-get-user",
          "--user-pool-id",
          poolId,
          "--username",
          username,
          "--output",
          "json",
        ],
        secret,
      ),
    "UserNotFoundException",
  );
}

function userInQaGroup(poolId, username, secret) {
  let token = "";
  do {
    const args = [
      "cognito-idp",
      "admin-list-groups-for-user",
      "--user-pool-id",
      poolId,
      "--username",
      username,
      "--output",
      "json",
    ];
    if (token) args.push("--next-token", token);
    const page = awsJson(args, secret);
    if ((page.Groups || []).some((group) => group.GroupName === QA_GROUP)) return true;
    token = page.NextToken || "";
  } while (token);
  return false;
}

function assertMayReset(poolId, account, secret) {
  if (!existingUser(poolId, account.email, secret)) return;
  if (!userInQaGroup(poolId, account.email, secret)) {
    throw new Error(`Refusing to reset ${account.key}: that account is not already in the QA group.`);
  }
}

function ensureUser(poolId, account, dir, secret) {
  const attributes = [
    { Name: "email", Value: account.email },
    { Name: "email_verified", Value: "true" },
    { Name: "name", Value: account.displayName },
  ];
  const created = allow(
    () =>
      awsJson(
        [
          "cognito-idp",
          "admin-create-user",
          "--cli-input-json",
          `file://${writeJson(dir, `create-${account.key}.json`, {
            UserPoolId: poolId,
            Username: account.email,
            MessageAction: "SUPPRESS",
            UserAttributes: attributes,
          })}`,
          "--output",
          "json",
        ],
        secret,
      ),
    "UsernameExistsException",
  );
  if (!created) {
    assertMayReset(poolId, account, secret);
    aws(
      [
        "cognito-idp",
        "admin-update-user-attributes",
        "--cli-input-json",
        `file://${writeJson(dir, `attrs-${account.key}.json`, {
          UserPoolId: poolId,
          Username: account.email,
          UserAttributes: attributes,
        })}`,
      ],
      secret,
    );
  }
  aws(
    [
      "cognito-idp",
      "admin-set-user-password",
      "--cli-input-json",
      `file://${writeJson(dir, `password-${account.key}.json`, {
        UserPoolId: poolId,
        Username: account.email,
        Password: secret,
        Permanent: true,
      })}`,
    ],
    secret,
  );
  const user = awsJson(
    [
      "cognito-idp",
      "admin-get-user",
      "--user-pool-id",
      poolId,
      "--username",
      account.email,
      "--output",
      "json",
    ],
    secret,
  );
  const sub = attribute(user, "sub");
  if (!sub) throw new Error(`Cognito did not return a user id for ${account.key}.`);
  return { ...account, sub };
}

function ensureGroup(poolId, secret) {
  const existing = allow(
    () =>
      awsJson(
        [
          "cognito-idp",
          "get-group",
          "--user-pool-id",
          poolId,
          "--group-name",
          QA_GROUP,
          "--output",
          "json",
        ],
        secret,
      ),
    "ResourceNotFoundException",
  );
  if (!existing) {
    aws(
      [
        "cognito-idp",
        "create-group",
        "--user-pool-id",
        poolId,
        "--group-name",
        QA_GROUP,
        "--description",
        "QA tester accounts for nicelist.co",
      ],
      secret,
    );
  }
}

function addToGroup(poolId, account, secret) {
  aws(
    [
      "cognito-idp",
      "admin-add-user-to-group",
      "--user-pool-id",
      poolId,
      "--username",
      account.email,
      "--group-name",
      QA_GROUP,
    ],
    secret,
  );
}

function markProfile(account, now, secret) {
  aws(
    [
      "dynamodb",
      "update-item",
      "--table-name",
      PROFILES_TABLE,
      "--key",
      JSON.stringify(profileKey(account.sub)),
      "--update-expression",
      "SET displayName = :name, email = :email, emailLower = :email, qa = :qa, createdAt = if_not_exists(createdAt, :now)",
      "--expression-attribute-values",
      JSON.stringify({
        ":name": { S: account.displayName },
        ":email": { S: account.email },
        ":qa": { BOOL: true },
        ":now": { S: now },
      }),
    ],
    secret,
  );
}

function seedFriendship(left, right, now, secret) {
  for (const key of pendingKeys(left, right).concat(pendingKeys(right, left))) {
    aws(
      [
        "dynamodb",
        "delete-item",
        "--table-name",
        RELATIONSHIPS_TABLE,
        "--key",
        JSON.stringify(key),
      ],
      secret,
    );
  }
  for (const item of [friendshipItem(left, right, now), friendshipItem(right, left, now)]) {
    aws(
      [
        "dynamodb",
        "put-item",
        "--table-name",
        RELATIONSHIPS_TABLE,
        "--item",
        JSON.stringify(item),
      ],
      secret,
    );
  }
}

export function main() {
  const secret = process.env.QA_ACCOUNT_PASSWORD || "";
  if (secret) process.stdout.write(`::add-mask::${secret}\n`);
  if (process.env.QA_USER_POOL_NAME && process.env.QA_USER_POOL_NAME !== PROD_POOL_NAME) {
    throw new Error(`Refusing to touch a pool other than ${PROD_POOL_NAME}.`);
  }
  const accounts = accountsFromEnv(process.env);
  const poolId = findPoolId(secret);
  for (const account of accounts) assertMayReset(poolId, account, secret);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nicelist-qa-"));
  try {
    ensureGroup(poolId, secret);
    const ready = accounts.map((account) => {
      const user = ensureUser(poolId, account, dir, secret);
      addToGroup(poolId, user, secret);
      markProfile(user, new Date().toISOString(), secret);
      console.log(`Reset ${user.key} (${user.email}).`);
      return user;
    });
    const now = new Date().toISOString();
    for (const [left, right] of friendshipPairs(ready)) {
      seedFriendship(left, right, now, secret);
    }
    console.log("The three QA accounts are friends with each other and in the Cognito group qa.");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

const entry = process.argv[1] && path.resolve(process.argv[1]);
if (entry && entry === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (error) {
    console.error(redact(error.message, process.env.QA_ACCOUNT_PASSWORD || ""));
    process.exit(1);
  }
}
