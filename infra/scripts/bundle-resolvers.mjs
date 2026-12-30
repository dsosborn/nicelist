import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function sourceWithoutExports(file) {
  const text = fs.readFileSync(path.join(root, file), "utf8");
  const exportAt = text.lastIndexOf("\nexport {");
  return (exportAt === -1 ? text : text.slice(0, exportAt)).replace(/^export /gm, "");
}

const domain = sourceWithoutExports("domain/rules.mjs");

const preamble = `
const PREFIX = "\${name_prefix}";
function tbl(name) {
  return PREFIX + "-" + name;
}
function defined(obj) {
  const out = {};
  Object.keys(obj).forEach((key) => {
    if (obj[key] !== undefined && obj[key] !== null) out[key] = obj[key];
  });
  return out;
}
function itemsOf(result) {
  return result && result.items ? result.items : [];
}
function findGift(gifts, id) {
  const found = (gifts || []).find((row) => row.id === id);
  return found || null;
}
function profileName(ctx) {
  if (ctx.stash.profile && ctx.stash.profile.displayName) return ctx.stash.profile.displayName;
  return displayNameFrom(ctx.stash.givenName, ctx.stash.email);
}
function finish(ctx, value) {
  ctx.stash.result = value;
  return value;
}
`;

const CODE_LIMIT = 30720;

function chunksOf(source) {
  const chunks = [];
  let i = 0;
  while (i < source.length) {
    while (i < source.length && /\s/.test(source[i])) i += 1;
    if (i >= source.length) break;
    const header = source.slice(i);
    const match = header.match(/^(?:function|const)\s+([A-Za-z0-9_]+)/);
    if (!match) {
      const next = source.indexOf("\n", i);
      i = next === -1 ? source.length : next + 1;
      continue;
    }
    const name = match[1];
    let j = i;
    let depth = 0;
    let started = false;
    let quote = null;
    while (j < source.length) {
      const char = source[j];
      if (quote) {
        if (char === "\\") {
          j += 2;
          continue;
        }
        if (char === quote) quote = null;
        j += 1;
        continue;
      }
      if (char === '"' || char === "'" || char === "`") {
        quote = char;
        j += 1;
        continue;
      }
      if (char === "{") {
        depth += 1;
        started = true;
      } else if (char === "}") {
        depth -= 1;
        if (started && depth === 0) {
          j += 1;
          if (source[j] === ";") j += 1;
          break;
        }
      } else if (char === ";" && !started) {
        j += 1;
        break;
      }
      j += 1;
    }
    chunks.push({ name, kind: header.startsWith("const") ? "const" : "function", code: source.slice(i, j).trim() });
    i = j;
  }
  return chunks;
}

// Indentation and whole-line comments cost bytes against the 32 KB limit and mean nothing to the
// runtime. No resolver or library code uses a multi-line string, so trimming lines is safe.
function compact(code) {
  return code
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line && line.indexOf("//") !== 0)
    .join("\n");
}

function referenced(code, names) {
  const found = [];
  for (const name of names) {
    if (new RegExp(`\\b${name}\\b`).test(code)) found.push(name);
  }
  return found;
}

function keptChunks(library, body) {
  const names = library.map((chunk) => chunk.name);
  const byName = new Map(library.map((chunk) => [chunk.name, chunk]));
  const keep = new Set();
  const queue = referenced(body, names);
  while (queue.length) {
    const name = queue.pop();
    if (keep.has(name)) continue;
    keep.add(name);
    const chunk = byName.get(name);
    if (!chunk) continue;
    for (const dep of referenced(chunk.code, names)) {
      if (!keep.has(dep)) queue.push(dep);
    }
  }
  return library.filter((chunk) => keep.has(chunk.name));
}

const library = chunksOf(domain).concat(chunksOf(preamble));
const srcDir = path.join(root, "resolver-src");
const outDir = path.join(root, "resolvers/built");
fs.mkdirSync(outDir, { recursive: true });

function splitResolver(source) {
  const imports = [];
  const bodyLines = [];
  for (const line of source.split("\n")) {
    if (line.startsWith("import ")) imports.push(line);
    else bodyLines.push(line);
  }
  return { imports: imports.join("\n"), body: bodyLines.join("\n").trim() };
}

function bundleBody(imports, body) {
  const used = keptChunks(library, body);
  const consts = used.filter((chunk) => chunk.kind === "const").map((chunk) => chunk.code);
  const functions = used.filter((chunk) => chunk.kind === "function").map((chunk) => chunk.code);
  return [imports, ...[...consts, ...functions, body].map(compact)].filter(Boolean).join("\n\n") + "\n";
}

function shapesOf(source) {
  const start = source.indexOf("const shapes = {");
  const end = source.indexOf("};", start);
  const shapes = {};
  for (const match of source.slice(start, end).matchAll(/(\w+):\s*"(\w+)"/g)) shapes[match[1]] = match[2];
  return shapes;
}

function skipQuoted(body, j) {
  const quote = body[j];
  j += 1;
  while (j < body.length) {
    if (body[j] === "\\") {
      j += 2;
      continue;
    }
    if (body[j] === quote) return j + 1;
    j += 1;
  }
  return j;
}

function matchPair(body, openAt, open, close) {
  let depth = 0;
  for (let j = openAt; j < body.length; j += 1) {
    const char = body[j];
    if (char === '"' || char === "'" || char === "`") {
      j = skipQuoted(body, j) - 1;
      continue;
    }
    if (char === open) depth += 1;
    else if (char === close) {
      depth -= 1;
      if (depth === 0) return j;
    }
  }
  return body.length - 1;
}

function topLevelStatements(body) {
  const statements = [];
  let i = 0;
  while (i < body.length) {
    while (i < body.length && /\s/.test(body[i])) i += 1;
    if (i >= body.length) break;
    let j = i;
    if (body.startsWith("if", i)) {
      const condEnd = matchPair(body, body.indexOf("(", i), "(", ")");
      j = condEnd + 1;
      while (j < body.length && /\s/.test(body[j])) j += 1;
      if (body[j] === "{") j = matchPair(body, j, "{", "}") + 1;
      else {
        while (j < body.length && body[j] !== ";") j += 1;
        if (body[j] === ";") j += 1;
      }
    } else {
      while (j < body.length && body[j] !== ";") j += 1;
      if (body[j] === ";") j += 1;
    }
    statements.push(body.slice(i, j).trim());
    i = j;
  }
  return statements;
}

function pipelineSourceFor(source, field) {
  const shapes = shapesOf(source);
  const shape = shapes[field] || "";
  const requestAt = source.indexOf("export function request");
  const responseAt = source.indexOf("export function response");
  const request = source.slice(requestAt, responseAt).trim();
  const responseBody = source.slice(source.indexOf("{", responseAt) + 1, source.lastIndexOf("}"));
  const kept = topLevelStatements(responseBody).filter((statement) => {
    if (statement.startsWith("if (stash.shape === ")) return statement.startsWith(`if (stash.shape === "${shape}")`);
    if (statement.startsWith('if (ctx.info.fieldName === "me")')) return field === "me";
    if (statement.startsWith('if (ctx.info.fieldName === "updateGift")')) return field === "updateGift";
    return true;
  });
  return `${source.slice(0, requestAt)} ${request}\n\nexport function response(ctx) {\n  ${kept.join("\n  ")}\n}\n`;
}

const sizes = [];
function writeBundle(file, source) {
  const { imports, body } = splitResolver(source);
  const bundled = bundleBody(imports, body);
  if (bundled.length > CODE_LIMIT) {
    throw new Error(`${file} is ${bundled.length} characters; CI allows ${CODE_LIMIT}`);
  }
  fs.writeFileSync(path.join(outDir, file), bundled);
  sizes.push([bundled.length, file]);
}

const stalePipeline = path.join(outDir, "pipeline.js");
if (fs.existsSync(stalePipeline)) fs.unlinkSync(stalePipeline);

const manifest = JSON.parse(fs.readFileSync(path.join(srcDir, "manifest.json"), "utf8"));
const pipelineSource = fs.readFileSync(path.join(srcDir, "pipeline.js"), "utf8");

for (const file of fs.readdirSync(srcDir)) {
  if (!file.endsWith(".js") || file === "pipeline.js") continue;
  writeBundle(file, fs.readFileSync(path.join(srcDir, file), "utf8"));
}

for (const key of Object.keys(manifest.pipelines)) {
  const field = key.split(".")[1];
  writeBundle(`pipeline.${key}.js`, pipelineSourceFor(pipelineSource, field));
}

sizes.sort((a, b) => b[0] - a[0]);
console.log("bundled", sizes.length, "resolvers");
for (const [size, file] of sizes) console.log(size, file);
