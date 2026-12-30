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
  { key: "parent", subEnv: "QA_PARENT_SUB", displayName: "QA Parent" },
  { key: "relative", subEnv: "QA_RELATIVE_SUB", displayName: "QA Relative" },
  { key: "owner", subEnv: "QA_OWNER_SUB", displayName: "QA Owner" },
];

export function passwordProblem(password) {
  if (!password) return "QA_ACCOUNT_PASSWORD is not set.";
  if (password.length < 8) return "QA_ACCOUNT_PASSWORD must be at least 8 characters.";
  if (!/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/[0-9]/.test(password)) {
    return "QA_ACCOUNT_PASSWORD must include an uppercase letter, a lowercase letter, and a number.";
  }
  return "";
}

export function normalizeEmail(email) {
  return String(email || "")
    .trim()
    .toLowerCase();
}

export function maskEmail(email) {
  const value = String(email || "").trim();
  const at = value.lastIndexOf("@");
  if (at < 1 || at === value.length - 1) return "(hidden)";
  return `${value[0]}@${value.slice(at + 1)}`;
}

export function modeFromEnv(env) {
  const mode = env.QA_ACCOUNTS_MODE;
  if (mode === "reset" || mode === "create" || mode === "audit") return mode;
  throw new Error("QA_ACCOUNTS_MODE must be reset, create, or audit.");
}

export function subsFromEnv(env) {
  const accounts = PERSONAS.map((persona) => {
    const sub = String(env[persona.subEnv] || "").trim();
    if (!sub) throw new Error(`${persona.subEnv} is not set.`);
    if (!/^[A-Za-z0-9._-]+$/.test(sub)) {
      throw new Error(`${persona.subEnv} is not a Cognito user id.`);
    }
    return { ...persona, sub };
  });
  if (new Set(accounts.map((account) => account.sub)).size !== accounts.length) {
    throw new Error("The three QA user ids must be different.");
  }
  return accounts;
}

export function createFromEnv(env) {
  const key = String(env.QA_CREATE_PERSONA || "")
    .trim()
    .toLowerCase();
  const persona = PERSONAS.find((item) => item.key === key);
  if (!persona) throw new Error("QA_CREATE_PERSONA must be parent, relative, or owner.");
  const email = normalizeEmail(env.QA_CREATE_EMAIL);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("QA_CREATE_EMAIL must be an email address.");
  }
  return { ...persona, email };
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
  let out = String(text || "");
  if (secret) out = out.split(secret).join("[redacted]");
  return out.replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, "[email]");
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
  const pinned = String(process.env.QA_USER_POOL_ID || "").trim();
  if (pinned) return pinned;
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
  const found = (user.Attributes || user.UserAttributes || []).find((item) => item.Name === name);
  return found ? found.Value : "";
}

function quoteFilter(value) {
  return String(value).replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

function listUsers(poolId, secret, filter) {
  const users = [];
  let token = "";
  do {
    const args = ["cognito-idp", "list-users", "--user-pool-id", poolId, "--output", "json"];
    if (filter) args.push("--filter", filter);
    if (token) args.push("--pagination-token", token);
    const page = awsJson(args, secret);
    users.push(...(page.Users || []));
    token = page.PaginationToken || "";
  } while (token);
  return users;
}

function emailTaken(poolId, rawEmail, secret) {
  const want = normalizeEmail(rawEmail);
  const trimmed = String(rawEmail || "").trim();
  for (const value of new Set([want, trimmed].filter(Boolean))) {
    if (listUsers(poolId, secret, `email = "${quoteFilter(value)}"`).length) return true;
  }
  if (listUsers(poolId, secret).some((user) => normalizeEmail(attribute(user, "email")) === want)) {
    return true;
  }
  const page = awsJson(
    [
      "dynamodb",
      "query",
      "--table-name",
      PROFILES_TABLE,
      "--index-name",
      "emailLower-index",
      "--key-condition-expression",
      "emailLower = :email",
      "--expression-attribute-values",
      JSON.stringify({ ":email": { S: want } }),
      "--output",
      "json",
    ],
    secret,
  );
  return (page.Items || []).length > 0;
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

function resolvePinnedUser(poolId, account, secret) {
  const matches = listUsers(poolId, secret, `sub = "${quoteFilter(account.sub)}"`);
  if (matches.length !== 1) {
    throw new Error(`Refusing to reset ${account.key}: that user id was not found.`);
  }
  const user = matches[0];
  const username = user.Username || "";
  const sub = attribute(user, "sub");
  if (!username || sub !== account.sub) {
    throw new Error(`Refusing to reset ${account.key}: that user id was not found.`);
  }
  if (!userInQaGroup(poolId, username, secret)) {
    throw new Error(`Refusing to reset ${account.key}: that account is not already in the QA group.`);
  }
  const email = attribute(user, "email");
  if (!email) throw new Error(`Cognito did not return an email for ${account.key}.`);
  return { ...account, username, email };
}

function requirePassword(env) {
  const problem = passwordProblem(env.QA_ACCOUNT_PASSWORD || "");
  if (problem) throw new Error(problem);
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

function addToGroup(poolId, username, secret) {
  aws(
    [
      "cognito-idp",
      "admin-add-user-to-group",
      "--user-pool-id",
      poolId,
      "--username",
      username,
      "--group-name",
      QA_GROUP,
    ],
    secret,
  );
}

function setPassword(poolId, username, dir, key, secret) {
  aws(
    [
      "cognito-idp",
      "admin-set-user-password",
      "--cli-input-json",
      `file://${writeJson(dir, `password-${key}.json`, {
        UserPoolId: poolId,
        Username: username,
        Password: secret,
        Permanent: true,
      })}`,
    ],
    secret,
  );
}

function markProfile(account, now, secret, withEmail) {
  const values = {
    ":name": { S: account.displayName },
    ":qa": { BOOL: true },
    ":now": { S: now },
  };
  let update =
    "SET displayName = :name, qa = :qa, createdAt = if_not_exists(createdAt, :now), emailLower = if_not_exists(emailLower, :emailLower)";
  values[":emailLower"] = { S: normalizeEmail(account.email) };
  if (withEmail) {
    update =
      "SET displayName = :name, email = :email, emailLower = :emailLower, qa = :qa, createdAt = if_not_exists(createdAt, :now)";
    values[":email"] = { S: account.email };
  }
  aws(
    [
      "dynamodb",
      "update-item",
      "--table-name",
      PROFILES_TABLE,
      "--key",
      JSON.stringify(profileKey(account.sub)),
      "--update-expression",
      update,
      "--expression-attribute-values",
      JSON.stringify(values),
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

function resetAccount(poolId, account, dir, secret) {
  aws(
    [
      "cognito-idp",
      "admin-update-user-attributes",
      "--cli-input-json",
      `file://${writeJson(dir, `attrs-${account.key}.json`, {
        UserPoolId: poolId,
        Username: account.username,
        UserAttributes: [{ Name: "name", Value: account.displayName }],
      })}`,
    ],
    secret,
  );
  setPassword(poolId, account.username, dir, account.key, secret);
  markProfile(account, new Date().toISOString(), secret, false);
}

function resetAll(secret) {
  requirePassword(process.env);
  const accounts = subsFromEnv(process.env);
  const poolId = findPoolId(secret);
  const ready = accounts.map((account) => resolvePinnedUser(poolId, account, secret));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nicelist-qa-"));
  try {
    for (const account of ready) {
      resetAccount(poolId, account, dir, secret);
      console.log(`Reset ${account.key} (${account.sub}).`);
    }
    const now = new Date().toISOString();
    for (const [left, right] of friendshipPairs(ready)) {
      seedFriendship(left, right, now, secret);
    }
    console.log("The three QA accounts are friends with each other and in the Cognito group qa.");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function createAccount(secret) {
  requirePassword(process.env);
  const account = createFromEnv(process.env);
  const poolId = findPoolId(secret);
  if (emailTaken(poolId, process.env.QA_CREATE_EMAIL, secret)) {
    throw new Error(`Refusing to create ${account.key}: that email already has an account.`);
  }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nicelist-qa-"));
  try {
    ensureGroup(poolId, secret);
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
              UserAttributes: [
                { Name: "email", Value: account.email },
                { Name: "email_verified", Value: "true" },
                { Name: "name", Value: account.displayName },
              ],
            })}`,
            "--output",
            "json",
          ],
          secret,
        ),
      "UsernameExistsException",
    );
    if (!created) {
      throw new Error(`Refusing to create ${account.key}: that email already has an account.`);
    }
    const user = created.User || {};
    const username = user.Username || "";
    const sub = attribute(user, "sub");
    if (!username || !sub) throw new Error(`Cognito did not return a user id for ${account.key}.`);
    setPassword(poolId, username, dir, account.key, secret);
    addToGroup(poolId, username, secret);
    markProfile({ ...account, username, sub }, new Date().toISOString(), secret, true);
    console.log(`Created ${account.key}. Save this user id as ${PERSONAS.find((item) => item.key === account.key).subEnv}:`);
    console.log(sub);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function listQaGroup(poolId, secret) {
  const users = [];
  let token = "";
  do {
    const args = [
      "cognito-idp",
      "list-users-in-group",
      "--user-pool-id",
      poolId,
      "--group-name",
      QA_GROUP,
      "--output",
      "json",
    ];
    if (token) args.push("--next-token", token);
    const page = awsJson(args, secret);
    users.push(...(page.Users || []));
    token = page.NextToken || "";
  } while (token);
  return users;
}

function audit(secret) {
  const poolId = findPoolId(secret);
  const users = listQaGroup(poolId, secret);
  console.log(`QA group members: ${users.length}`);
  for (const user of users) {
    const sub = attribute(user, "sub") || "(no sub)";
    console.log(`${sub} ${maskEmail(attribute(user, "email"))}`);
  }
}

export function main() {
  const secret = process.env.QA_ACCOUNT_PASSWORD || "";
  if (secret) process.stdout.write(`::add-mask::${secret}\n`);
  if (process.env.QA_USER_POOL_NAME && process.env.QA_USER_POOL_NAME !== PROD_POOL_NAME) {
    throw new Error(`Refusing to touch a pool other than ${PROD_POOL_NAME}.`);
  }
  const mode = modeFromEnv(process.env);
  if (mode === "audit") {
    audit(secret);
    return;
  }
  if (mode === "create") {
    createAccount(secret);
    return;
  }
  resetAll(secret);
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
