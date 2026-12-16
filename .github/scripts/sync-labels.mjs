import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export function parseLabels(text) {
  const labels = [];
  let current = null;
  for (const line of text.split("\n")) {
    const name = line.match(/^- name:\s+(.+?)\s*$/);
    if (name) {
      current = { name: unquote(name[1]) };
      labels.push(current);
      continue;
    }
    if (!current) continue;
    const color = line.match(/^\s+color:\s+"?([0-9a-fA-F]{6})"?\s*$/);
    const description = line.match(/^\s+description:\s+(.+?)\s*$/);
    if (color) current.color = color[1];
    if (description) current.description = unquote(description[1]);
  }
  return labels;
}

function unquote(value) {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

export function labelsFile() {
  return path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../labels.yml");
}

async function github(token, method, apiPath, body) {
  const response = await fetch(`https://api.github.com${apiPath}`, {
    method,
    headers: {
      accept: "application/vnd.github+json",
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
      "user-agent": "nicelist-label-sync",
      "x-github-api-version": "2022-11-28",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return response;
}

export async function syncLabels(labels, { token, repository, request = github }) {
  const [owner, repo] = String(repository || "").split("/");
  if (!token || !owner || !repo) throw new Error("GITHUB_TOKEN and GITHUB_REPOSITORY are required.");
  for (const label of labels) {
    if (!label.name || !label.color || !label.description) {
      throw new Error(`Label ${label.name || "(missing name)"} needs a name, color, and description.`);
    }
    const payload = {
      name: label.name,
      color: label.color,
      description: label.description,
    };
    const created = await request(token, "POST", `/repos/${owner}/${repo}/labels`, payload);
    if (created.status === 201) {
      console.log(`Created ${label.name}.`);
      continue;
    }
    if (created.status !== 422) {
      throw new Error(`Could not create ${label.name} (${created.status}).`);
    }
    const updated = await request(
      token,
      "PATCH",
      `/repos/${owner}/${repo}/labels/${encodeURIComponent(label.name)}`,
      payload,
    );
    if (!updated.ok) throw new Error(`Could not update ${label.name} (${updated.status}).`);
    console.log(`Updated ${label.name}.`);
  }
}

const entry = process.argv[1] && path.resolve(process.argv[1]);
if (entry && entry === fileURLToPath(import.meta.url)) {
  const labels = parseLabels(fs.readFileSync(labelsFile(), "utf8"));
  syncLabels(labels, {
    token: process.env.GITHUB_TOKEN,
    repository: process.env.GITHUB_REPOSITORY,
  }).catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
